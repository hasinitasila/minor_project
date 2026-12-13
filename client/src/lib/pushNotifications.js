import { api } from './api.js';

export function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding)
    .replace(/-/g, '+')
    .replace(/_/g, '/');

  const rawData =
    typeof window !== 'undefined' && typeof window.atob === 'function'
      ? window.atob(base64)
      : Buffer.from(base64, 'base64').toString('binary');

  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

/**
 * Compare a subscription's applicationServerKey (ArrayBuffer / Uint8Array)
 * with the server's expected VAPID public key Uint8Array.
 */
export function doKeysMatch(existingKey, expectedKey) {
  if (!existingKey || !expectedKey) return false;
  const existingBytes =
    existingKey instanceof Uint8Array
      ? existingKey
      : new Uint8Array(existingKey);

  const expectedBytes =
    typeof expectedKey === 'string'
      ? urlBase64ToUint8Array(expectedKey)
      : expectedKey instanceof Uint8Array
      ? expectedKey
      : new Uint8Array(expectedKey);

  if (existingBytes.length !== expectedBytes.length) return false;
  for (let i = 0; i < existingBytes.length; i++) {
    if (existingBytes[i] !== expectedBytes[i]) return false;
  }
  return true;
}

export function isIosDevice() {
  return (
    ['iPad Simulator', 'iPhone Simulator', 'iPod Simulator', 'iPad', 'iPhone', 'iPod'].includes(navigator.platform) ||
    (navigator.userAgent.includes('Mac') && 'ontouchend' in document)
  );
}

export function checkPushSupport() {
  const hasSW = typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
  const hasPush = typeof window !== 'undefined' && 'PushManager' in window;
  const hasNotification = typeof window !== 'undefined' && 'Notification' in window;
  const supported = hasSW && hasPush && hasNotification;

  return {
    supported,
    isIos: typeof navigator !== 'undefined' ? isIosDevice() : false,
    isStandalone:
      typeof window !== 'undefined'
        ? window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true
        : false,
    permission: hasNotification ? Notification.permission : 'denied',
  };
}

/**
 * Ensure the browser PushSubscription uses the server's current VAPID public key.
 * If an existing subscription uses an outdated key, unsubscribes it (local + server)
 * and creates a fresh subscription with the current key.
 */
export async function ensureSubscriptionMatchesKey({
  registration,
  publicKey,
  apiClient = api,
  forcePost = false,
}) {
  if (!registration || !publicKey) {
    throw new Error('Service worker registration and public key are required.');
  }

  const expectedKeyBytes = urlBase64ToUint8Array(publicKey);
  let subscription = await registration.pushManager.getSubscription();
  let rotated = false;

  if (subscription) {
    const existingServerKey = subscription.options?.applicationServerKey;
    const matches = doKeysMatch(existingServerKey, expectedKeyBytes);

    if (!matches) {
      rotated = true;
      const oldEndpoint = subscription.endpoint;
      try {
        await apiClient.post('/api/push/unsubscribe', { endpoint: oldEndpoint });
      } catch {
        // Best effort cleanup of stale endpoint on server
      }
      await subscription.unsubscribe();
      subscription = null;
    }
  }

  let created = false;
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: expectedKeyBytes,
    });
    created = true;
  }

  if (created || forcePost) {
    const subJson = subscription.toJSON();
    await apiClient.post('/api/push/subscribe', {
      endpoint: subscription.endpoint,
      keys: {
        p256dh: subJson.keys?.p256dh,
        auth: subJson.keys?.auth,
      },
    });
  }

  return { subscription, rotated, created };
}

/**
 * Get current push subscription if active
 */
export async function getDeviceSubscription() {
  const { supported } = checkPushSupport();
  if (!supported) return null;

  try {
    const registration = await navigator.serviceWorker.ready;
    return await registration.pushManager.getSubscription();
  } catch (err) {
    console.error('[Push Client] Error checking subscription:', err);
    return null;
  }
}

/**
 * Subscribe device: request permission, fetch VAPID key, rotate if key changed, and save to backend
 */
export async function subscribeDevice() {
  const { supported, isIos } = checkPushSupport();
  if (!supported) {
    if (isIos) {
      throw new Error('On iOS, Web Push requires adding this app to your Home Screen first (Share > Add to Home Screen).');
    }
    throw new Error('Push notifications are not supported in this browser.');
  }

  // Request browser permission
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error(
      permission === 'denied'
        ? 'Notifications are blocked in your browser settings. Please enable notifications for this site in your browser settings.'
        : 'Notification permission was dismissed.'
    );
  }

  const registration = await navigator.serviceWorker.ready;
  const { publicKey } = await api.get('/api/push/public-key');
  if (!publicKey) {
    throw new Error('Server public VAPID key is not configured.');
  }

  const { subscription } = await ensureSubscriptionMatchesKey({
    registration,
    publicKey,
    apiClient: api,
    forcePost: true,
  });

  return subscription;
}

/**
 * Explicitly unsubscribe locally + remove server row + subscribe fresh
 */
export async function reRegisterDevice() {
  const { supported, isIos } = checkPushSupport();
  if (!supported) {
    if (isIos) {
      throw new Error('On iOS, add this app to your Home Screen first to enable notifications.');
    }
    throw new Error('Push notifications are not supported in this browser.');
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error(
      permission === 'denied'
        ? 'Notifications are blocked in your browser settings. Allow notifications in site settings and try again.'
        : 'Notification permission was not granted.'
    );
  }

  const registration = await navigator.serviceWorker.ready;
  const existing = await registration.pushManager.getSubscription();

  if (existing) {
    try {
      await api.post('/api/push/unsubscribe', { endpoint: existing.endpoint });
    } catch (err) {
      console.warn('[Push Client] Server cleanup warning during re-register:', err.message);
    }
    await existing.unsubscribe();
  }

  const { publicKey } = await api.get('/api/push/public-key');
  if (!publicKey) {
    throw new Error('Server public VAPID key is not configured.');
  }

  const convertedKey = urlBase64ToUint8Array(publicKey);
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: convertedKey,
  });

  const subJson = subscription.toJSON();
  await api.post('/api/push/subscribe', {
    endpoint: subscription.endpoint,
    keys: {
      p256dh: subJson.keys?.p256dh,
      auth: subJson.keys?.auth,
    },
  });

  return subscription;
}

/**
 * Unsubscribe device: unsubscribe pushManager and tell backend to remove
 */
export async function unsubscribeDevice() {
  try {
    const subscription = await getDeviceSubscription();
    if (subscription) {
      const endpoint = subscription.endpoint;
      try {
        await api.post('/api/push/unsubscribe', { endpoint });
      } catch (err) {
        console.warn('[Push Client] Backend unsubscribe warning:', err.message);
      }
      await subscription.unsubscribe();
    }
    return true;
  } catch (err) {
    console.error('[Push Client] Error unsubscribing:', err);
    throw err;
  }
}

/**
 * Shared Device Handler: Silently re-register on login if permission is already granted
 * (rotates automatically if server VAPID public key changed).
 */
export async function syncPushOnLogin() {
  const { supported, permission } = checkPushSupport();
  if (!supported || permission !== 'granted') return;

  try {
    const registration = await navigator.serviceWorker.ready;
    const { publicKey } = await api.get('/api/push/public-key');
    if (!publicKey) return;

    await ensureSubscriptionMatchesKey({
      registration,
      publicKey,
      apiClient: api,
      forcePost: true,
    });
  } catch (err) {
    console.warn('[Push Client] Auto-sync subscription on login failed:', err.message);
  }
}

/**
 * Session Restore Handler: Repairs missing server subscription or key mismatch without
 * triggering unnecessary POST /subscribe calls on every page reload.
 */
export async function syncPushIfNeeded() {
  const { supported, permission } = checkPushSupport();
  if (!supported || permission !== 'granted') return;

  try {
    const registration = await navigator.serviceWorker.ready;
    const existing = await registration.pushManager.getSubscription();
    const { publicKey } = await api.get('/api/push/public-key');
    if (!publicKey) return;

    const expectedBytes = urlBase64ToUint8Array(publicKey);
    const keyMatches = existing
      ? doKeysMatch(existing.options?.applicationServerKey, expectedBytes)
      : false;

    if (!existing || !keyMatches) {
      await ensureSubscriptionMatchesKey({
        registration,
        publicKey,
        apiClient: api,
        forcePost: true,
      });
      return;
    }

    // Check server status (read-only) to verify row wasn't deleted/pruned
    const status = await api.get(
      `/api/push/status?endpoint=${encodeURIComponent(existing.endpoint)}`
    );
    if (!status?.deviceRegistered) {
      await ensureSubscriptionMatchesKey({
        registration,
        publicKey,
        apiClient: api,
        forcePost: true,
      });
    }
  } catch (err) {
    console.warn('[Push Client] Session restore push sync skipped:', err.message);
  }
}

/**
 * Collect detailed diagnostics for Notification Settings UI
 */
export async function getPushDiagnostics() {
  const support = checkPushSupport();

  if (!support.supported) {
    return {
      ...support,
      swState: 'unsupported',
      swScope: null,
      hasLocalSubscription: false,
      keyMismatch: false,
      serverStatus: null,
    };
  }

  let swState = 'not_registered';
  let swScope = null;
  let subscription = null;

  try {
    const reg = await navigator.serviceWorker.getRegistration('/');
    if (reg) {
      swScope = reg.scope;
      if (reg.active) swState = `active (${reg.active.state})`;
      else if (reg.installing) swState = 'installing';
      else if (reg.waiting) swState = 'waiting';
      else swState = 'registered';
      subscription = await reg.pushManager.getSubscription();
    }
  } catch (err) {
    swState = `error: ${err.message}`;
  }

  let keyMismatch = false;
  let serverStatus = null;

  try {
    const [{ publicKey }, statusRes] = await Promise.all([
      api.get('/api/push/public-key').catch(() => ({ publicKey: '' })),
      api
        .get(
          subscription?.endpoint
            ? `/api/push/status?endpoint=${encodeURIComponent(subscription.endpoint)}`
            : '/api/push/status'
        )
        .catch(() => null),
    ]);

    serverStatus = statusRes;

    if (subscription && publicKey) {
      const expectedBytes = urlBase64ToUint8Array(publicKey);
      keyMismatch = !doKeysMatch(subscription.options?.applicationServerKey, expectedBytes);
    }
  } catch {
    // Keep partial diagnostics
  }

  return {
    ...support,
    swState,
    swScope,
    hasLocalSubscription: Boolean(subscription),
    keyMismatch,
    serverStatus,
  };
}

/**
 * Shared Device Handler: Unsubscribe current device endpoint before logout token is wiped
 */
export async function unsubscribeOnLogout() {
  const { supported } = checkPushSupport();
  if (!supported) return;

  try {
    const registration = await navigator.serviceWorker.ready;
    const subscription = await registration.pushManager.getSubscription();
    if (subscription?.endpoint) {
      await api.post('/api/push/unsubscribe', { endpoint: subscription.endpoint });
    }
  } catch (err) {
    console.warn('[Push Client] Unsubscribe on logout warning:', err.message);
  }
}

/**
 * Close any active notification matching a tag (e.g. walkin-123 on resolution or expiry)
 */
export function closePushNotificationByTag(tag) {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator) || !tag) return;
  navigator.serviceWorker.ready
    .then((registration) => registration.getNotifications({ tag }))
    .then((notifications) => {
      notifications.forEach((n) => n.close());
    })
    .catch(() => {});
}
