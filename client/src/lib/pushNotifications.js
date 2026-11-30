import { api } from './api';

export function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding)
    .replace(/-/g, '+')
    .replace(/_/g, '/');

  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);

  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isIosDevice() {
  return (
    ['iPad Simulator', 'iPhone Simulator', 'iPod Simulator', 'iPad', 'iPhone', 'iPod'].includes(navigator.platform) ||
    (navigator.userAgent.includes('Mac') && 'ontouchend' in document)
  );
}

export function checkPushSupport() {
  const hasSW = 'serviceWorker' in navigator;
  const hasPush = 'PushManager' in window;
  const hasNotification = 'Notification' in window;
  const supported = hasSW && hasPush && hasNotification;

  return {
    supported,
    isIos: isIosDevice(),
    isStandalone: window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true,
    permission: hasNotification ? Notification.permission : 'denied',
  };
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
 * Subscribe device: request permission, fetch VAPID key, subscribe via pushManager, and send to backend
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

  // Fetch VAPID public key from backend
  const { publicKey } = await api.get('/api/push/public-key');
  if (!publicKey) {
    throw new Error('Server public VAPID key is not configured.');
  }

  const convertedKey = urlBase64ToUint8Array(publicKey);

  // Subscribe with PushManager
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: convertedKey,
  });

  const subJson = subscription.toJSON();

  // Send to backend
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
 */
export async function syncPushOnLogin() {
  const { supported, permission } = checkPushSupport();
  if (!supported || permission !== 'granted') return;

  try {
    const registration = await navigator.serviceWorker.ready;
    let subscription = await registration.pushManager.getSubscription();

    if (!subscription) {
      const { publicKey } = await api.get('/api/push/public-key');
      if (!publicKey) return;
      const convertedKey = urlBase64ToUint8Array(publicKey);
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: convertedKey,
      });
    }

    if (subscription) {
      const subJson = subscription.toJSON();
      await api.post('/api/push/subscribe', {
        endpoint: subscription.endpoint,
        keys: {
          p256dh: subJson.keys?.p256dh,
          auth: subJson.keys?.auth,
        },
      });
    }
  } catch (err) {
    console.warn('[Push Client] Auto-sync subscription on login failed:', err.message);
  }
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
  if (!('serviceWorker' in navigator) || !tag) return;
  navigator.serviceWorker.ready
    .then((registration) => registration.getNotifications({ tag }))
    .then((notifications) => {
      notifications.forEach((n) => n.close());
    })
    .catch(() => {});
}
