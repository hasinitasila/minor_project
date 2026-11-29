import rateLimit from 'express-rate-limit';
import { query } from '../db/index.js';
import { getVapidPublicKey, sendToUsers } from '../services/push.js';

// Rate limit: 20 per hour per user for subscribing
export const subscribeLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 20,
  keyGenerator: (req) => String(req.user?.id || req.ip),
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    message: 'Too many subscription attempts. Limit is 20 per hour per user.',
  },
});

// Rate limit: 5 per minute per user for test pushes
export const testPushLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 5,
  keyGenerator: (req) => String(req.user?.id || req.ip),
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    message: 'Too many test notifications requested. Limit is 5 per minute.',
  },
});

/**
 * GET /api/push/public-key
 * Returns VAPID public key at runtime
 */
export const getPublicKey = (req, res) => {
  const publicKey = getVapidPublicKey();
  return res.json({ publicKey });
};

/**
 * POST /api/push/subscribe
 * Register or reassign a Web Push subscription
 */
export const subscribePush = async (req, res, next) => {
  try {
    const { endpoint, keys, userAgent } = req.body || {};

    if (!endpoint || typeof endpoint !== 'string' || endpoint.length > 1000) {
      return res.status(400).json({
        message: 'Endpoint must be a valid URL under 1000 characters.',
      });
    }

    if (!endpoint.startsWith('https://')) {
      return res.status(400).json({
        message: 'Endpoint must use HTTPS protocol.',
      });
    }

    if (!keys || typeof keys !== 'object') {
      return res.status(400).json({
        message: 'Subscription keys object is required.',
      });
    }

    const { p256dh, auth } = keys;
    if (!p256dh || typeof p256dh !== 'string' || p256dh.trim().length === 0) {
      return res.status(400).json({
        message: 'p256dh key is required and cannot be empty.',
      });
    }

    if (!auth || typeof auth !== 'string' || auth.trim().length === 0) {
      return res.status(400).json({
        message: 'auth key is required and cannot be empty.',
      });
    }

    const userId = req.user.id;
    const ua = (typeof userAgent === 'string' && userAgent.length < 500)
      ? userAgent
      : req.headers['user-agent'] || null;

    // Upsert by endpoint: reassigns to current user if previously registered to another user
    const upsertRes = await query(
      `INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, user_agent, created_at)
       VALUES ($1, $2, $3, $4, $5, NOW())
       ON CONFLICT (endpoint)
       DO UPDATE SET
         user_id = EXCLUDED.user_id,
         p256dh = EXCLUDED.p256dh,
         auth = EXCLUDED.auth,
         user_agent = EXCLUDED.user_agent,
         created_at = NOW()
       RETURNING id, user_id, endpoint, created_at`,
      [userId, endpoint.trim(), p256dh.trim(), auth.trim(), ua]
    );

    return res.status(201).json({
      success: true,
      message: 'Push subscription registered successfully.',
      subscription: {
        id: upsertRes.rows[0].id,
        user_id: upsertRes.rows[0].user_id,
      },
    });
  } catch (err) {
    next(err);
  }
};

/**
 * POST /api/push/unsubscribe
 * Deletes subscription for the given endpoint, only if it belongs to current user
 */
export const unsubscribePush = async (req, res, next) => {
  try {
    const { endpoint } = req.body || {};

    if (!endpoint || typeof endpoint !== 'string') {
      return res.status(400).json({
        message: 'Endpoint is required to unsubscribe.',
      });
    }

    const deleteRes = await query(
      `DELETE FROM push_subscriptions
       WHERE endpoint = $1 AND user_id = $2
       RETURNING id`,
      [endpoint.trim(), req.user.id]
    );

    const deleted = deleteRes.rowCount > 0;
    return res.json({
      success: true,
      message: deleted
        ? 'Unsubscribed successfully.'
        : 'Subscription not found for this user.',
      deleted,
    });
  } catch (err) {
    next(err);
  }
};

/**
 * POST /api/push/test
 * Sends a test push notification to current user's devices only
 */
export const testPush = async (req, res, next) => {
  try {
    const userId = req.user.id;

    // Fire and forget
    sendToUsers([userId], {
      title: 'Test notification',
      body: 'Push notifications are working!',
      tag: 'test-notification',
      url: '/',
      kind: 'test',
    }).catch((err) => {
      console.error('[Push Test] Error sending test notification:', err.message);
    });

    return res.json({
      success: true,
      message: 'Test notification dispatched to your devices.',
    });
  } catch (err) {
    next(err);
  }
};
