/**
 * SmartSociety Service Worker for Web Push Notifications
 * Scope: "/" - No caching or offline interceptors.
 */

self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

// Push Event: Handle incoming push message
self.addEventListener('push', (event) => {
  if (!event.data) return;

  let payload = {};
  try {
    payload = event.data.json();
  } catch (err) {
    payload = {
      title: 'SmartSociety Alert',
      body: event.data.text(),
    };
  }

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      // If any window client of this app is currently visible AND focused, do not show system notification
      const isVisibleAndFocused = clientList.some(
        (client) => client.visibilityState === 'visible' && client.focused
      );

      if (isVisibleAndFocused) {
        return; // In-app popup/toasts already cover it
      }

      const options = {
        body: payload.body || '',
        tag: payload.tag,
        icon: '/icon-192.png',
        badge: '/icon-192.png',
        requireInteraction: Boolean(payload.requireInteraction),
        data: {
          url: payload.url || '/',
        },
      };

      return self.registration.showNotification(
        payload.title || 'SmartSociety Notification',
        options
      );
    })
  );
});

// Notification Click Event: Focus existing tab and navigate, or open new window
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.url || '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      // If a window is already open, focus it and navigate
      for (const client of clientList) {
        if ('focus' in client) {
          if ('navigate' in client) {
            client.navigate(targetUrl);
          }
          return client.focus();
        }
      }

      // If no window is open, open a new window
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});

// Message Listener (optional helper to close notification by tag)
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'CLOSE_TAG' && event.data.tag) {
    event.waitUntil(
      self.registration.getNotifications({ tag: event.data.tag }).then((notifications) => {
        notifications.forEach((n) => n.close());
      })
    );
  }
});
