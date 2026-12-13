import { setVapidDetails, sendNotification } from 'web-push';
import { query } from '../db/index.js';

let vapidInitialized = false;
let lastVapidConfigKey = '';

/**
 * Ensure web-push VAPID details are configured from environment variables.
 * Safe against ESM import hoisting where dotenv.config() may run after module load.
 */
export const ensureVapidConfigured = () => {
  const vapidPublicKey = process.env.VAPID_PUBLIC_KEY?.trim();
  const vapidPrivateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  const vapidSubject = (process.env.VAPID_SUBJECT || 'mailto:admin@societyhub.local').trim();

  if (!vapidPublicKey || !vapidPrivateKey) {
    return false;
  }

  const configSignature = `${vapidSubject}:${vapidPublicKey}`;
  if (vapidInitialized && lastVapidConfigKey === configSignature) {
    return true;
  }

  try {
    setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);
    vapidInitialized = true;
    lastVapidConfigKey = configSignature;
    return true;
  } catch (err) {
    console.error('[Push Service] Failed to configure VAPID details:', err.message);
    return false;
  }
};

// Attempt initial configuration at load time if env is already populated
ensureVapidConfigured();

/**
 * Injectable low-level send function for testing & stubbing
 */
let lowLevelSendFn = async (subscription, payloadString, options) => {
  if (!ensureVapidConfigured()) {
    throw new Error('VAPID keys are not configured on the server.');
  }
  return sendNotification(subscription, payloadString, options);
};

export const setSendNotificationFn = (fn) => {
  lowLevelSendFn = fn;
};

export const resetSendNotificationFn = () => {
  lowLevelSendFn = async (subscription, payloadString, options) => {
    if (!ensureVapidConfigured()) {
      throw new Error('VAPID keys are not configured on the server.');
    }
    return sendNotification(subscription, payloadString, options);
  };
};

export const getVapidPublicKey = () => {
  return process.env.VAPID_PUBLIC_KEY?.trim() || '';
};

const sanitizeErrorBody = (rawBody) => {
  if (!rawBody) return null;
  const text = typeof rawBody === 'string' ? rawBody : String(rawBody);
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return null;
  return cleaned.length > 250 ? `${cleaned.slice(0, 250)}...` : cleaned;
};

/**
 * Send push notification to a list of user IDs
 * - Looks up active subscriptions for active users only
 * - Sends with web-push in parallel with a short timeout
 * - Deletes subscriptions on 404/410 Gone
 * - Logs status code and push service error body without logging endpoints or keys
 * - Never throws into the caller
 * - Payload kept under 2 KB
 */
export const sendToUsers = async (userIds, payload = {}, options = {}) => {
  try {
    const rawIds = Array.isArray(userIds) ? userIds : [userIds];
    const ids = Array.from(
      new Set(rawIds.map((id) => parseInt(id, 10)).filter((id) => !isNaN(id) && id > 0))
    );

    if (ids.length === 0) {
      return { sent: 0, failed: 0, removed: 0, totalSubscriptions: 0, failures: [] };
    }

    // Look up active subscriptions for active users only
    const subRes = await query(
      `SELECT ps.id, ps.user_id, ps.endpoint, ps.p256dh, ps.auth
       FROM push_subscriptions ps
       JOIN users u ON ps.user_id = u.id
       WHERE ps.user_id = ANY($1::int[]) AND u.is_active = true`,
      [ids]
    );

    const subscriptions = subRes.rows;
    if (subscriptions.length === 0) {
      return { sent: 0, failed: 0, removed: 0, totalSubscriptions: 0, failures: [] };
    }

    // Sanitize & build payload: title, body, tag, url, requireInteraction, kind
    const cleanPayload = {
      title: String(payload.title || 'SocietyHub Notification'),
      body: String(payload.body || ''),
      tag: payload.tag ? String(payload.tag) : undefined,
      url: payload.url ? String(payload.url) : '/',
      requireInteraction: Boolean(payload.requireInteraction),
      kind: payload.kind ? String(payload.kind) : undefined,
    };

    let payloadString = JSON.stringify(cleanPayload);
    // Ensure payload stays well under 2 KB (2048 bytes)
    if (Buffer.byteLength(payloadString, 'utf8') > 2000) {
      cleanPayload.body = cleanPayload.body.slice(0, 500) + '...';
      payloadString = JSON.stringify(cleanPayload);
    }

    const sendOptions = {
      TTL: options.TTL !== undefined ? options.TTL : 86400, // default 24h
      urgency: options.urgency || 'normal',
      timeout: options.timeout || 5000, // 5s short timeout
      ...options,
    };

    let sent = 0;
    let failed = 0;
    let removed = 0;
    const staleSubscriptionIds = [];
    const successfulIds = [];
    const failures = [];

    // Run sends in parallel
    const promises = subscriptions.map(async (sub) => {
      const pushSubscription = {
        endpoint: sub.endpoint,
        keys: {
          p256dh: sub.p256dh,
          auth: sub.auth,
        },
      };

      try {
        await lowLevelSendFn(pushSubscription, payloadString, sendOptions);
        sent++;
        successfulIds.push(sub.id);
      } catch (err) {
        failed++;
        const statusCode = err.statusCode || err.status || null;
        const errorBody = sanitizeErrorBody(err.body);
        const message = err.message || 'Unknown push error';

        failures.push({
          statusCode,
          message,
          body: errorBody,
        });

        // 404 Not Found or 410 Gone means the subscription has expired or unsubscribed on the push service
        if (statusCode === 404 || statusCode === 410) {
          staleSubscriptionIds.push(sub.id);
          console.warn(
            `[Push Service] Subscription ID ${sub.id} expired/gone (status: ${statusCode})${errorBody ? ` | body: ${errorBody}` : ''}. Removing stale row.`
          );
        } else {
          // Log status code and error body without logging endpoints or keys
          const mismatchHint =
            statusCode === 401 || statusCode === 403
              ? ' (VAPID key mismatch or unauthorized; client must re-register)'
              : '';
          console.error(
            `[Push Service] Delivery failure for subscription ID ${sub.id} (status: ${statusCode || 'error'}): ${message}${errorBody ? ` | body: ${errorBody}` : ''}${mismatchHint}`
          );
        }
      }
    });

    await Promise.allSettled(promises);

    // Clean up stale 404/410 subscriptions
    if (staleSubscriptionIds.length > 0) {
      try {
        await query(
          `DELETE FROM push_subscriptions WHERE id = ANY($1::int[])`,
          [staleSubscriptionIds]
        );
        removed = staleSubscriptionIds.length;
      } catch (delErr) {
        console.error('[Push Service] Error deleting stale subscriptions:', delErr.message);
      }
    }

    // Update last_success_at for successful pushes
    if (successfulIds.length > 0) {
      try {
        await query(
          `UPDATE push_subscriptions SET last_success_at = NOW() WHERE id = ANY($1::int[])`,
          [successfulIds]
        );
      } catch {
        // Quiet fail
      }
    }

    return {
      sent,
      failed,
      removed,
      totalSubscriptions: subscriptions.length,
      failures,
    };
  } catch (err) {
    // NEVER throw into caller
    console.error('[Push Service] Top-level sendToUsers failure:', err.message);
    return {
      sent: 0,
      failed: 0,
      removed: 0,
      totalSubscriptions: 0,
      failures: [{ statusCode: null, message: err.message, body: null }],
    };
  }
};

/**
 * Helper: send push to all active residents of a flat
 */
export const sendToFlat = async (flatId, payload = {}, options = {}) => {
  try {
    const fId = parseInt(flatId, 10);
    if (isNaN(fId)) return { sent: 0, failed: 0, removed: 0, totalSubscriptions: 0, failures: [] };

    const res = await query(
      `SELECT id FROM users WHERE flat_id = $1 AND role = 'resident' AND is_active = true`,
      [fId]
    );
    const userIds = res.rows.map((r) => r.id);
    return sendToUsers(userIds, payload, options);
  } catch (err) {
    console.error('[Push Service] sendToFlat error:', err.message);
    return { sent: 0, failed: 0, removed: 0, totalSubscriptions: 0, failures: [] };
  }
};

/**
 * Helper: send push to all active users with a specific role
 */
export const sendToRole = async (role, payload = {}, options = {}) => {
  try {
    const res = await query(
      `SELECT id FROM users WHERE role = $1 AND is_active = true`,
      [role]
    );
    const userIds = res.rows.map((r) => r.id);
    return sendToUsers(userIds, payload, options);
  } catch (err) {
    console.error('[Push Service] sendToRole error:', err.message);
    return { sent: 0, failed: 0, removed: 0, totalSubscriptions: 0, failures: [] };
  }
};

/**
 * Helper: send push to all active users with any of the specified roles
 */
export const sendToRoles = async (roles, payload = {}, options = {}) => {
  try {
    const roleList = Array.isArray(roles) ? roles : [roles];
    const res = await query(
      `SELECT id FROM users WHERE role = ANY($1::varchar[]) AND is_active = true`,
      [roleList]
    );
    const userIds = res.rows.map((r) => r.id);
    return sendToUsers(userIds, payload, options);
  } catch (err) {
    console.error('[Push Service] sendToRoles error:', err.message);
    return { sent: 0, failed: 0, removed: 0, totalSubscriptions: 0, failures: [] };
  }
};
