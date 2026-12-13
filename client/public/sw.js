/**
 * SocietyHub Service Worker for Web Push Notifications
 * Scope: "/" - No caching or offline interceptors.
 */

self.addEventListener('install', () => {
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
  } catch {
    payload = {
      title: 'SocietyHub Alert',
      body: event.data.text(),
    };
  }

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      // Skip system notification ONLY when a window of this app is BOTH visible AND focused,
      // EXCEPT for explicit test notifications triggered by the user from Notification Settings.
      const isVisibleAndFocused = clientList.some(
        (client) => client.visibilityState === 'visible' && client.focused === true
      );

      if (payload.kind !== 'test' && isVisibleAndFocused) {
        return;
      }

      const options = {
        body: payload.body || '',
        icon: '/icon-192.png',
        badge: '/icon-192.png',
        requireInteraction: Boolean(payload.requireInteraction),
        data: {
          url: payload.url || '/',
        },
      };

      if (payload.tag) {
        options.tag = payload.tag;
      }

      return self.registration.showNotification(
        payload.title || 'SocietyHub Notification',
        options
      );
    })
  );
});

// Notification Click Event: Focus existing tab and navigate if needed, or open new window
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const rawTargetUrl = event.notification.data?.url || '/';
  const fullTargetUrl = new URL(rawTargetUrl, self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          if (client.url !== fullTargetUrl && 'navigate' in client) {
            try {
              await client.navigate(fullTargetUrl);
            } catch {
              // Ignore navigate errors if restricted
            }
          }
          return client.focus();
        }
      }

      if (self.clients.openWindow) {
        return self.clients.openWindow(fullTargetUrl);
      }
    })
  );
});

// Message Listener (helper to close notification by tag)
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'CLOSE_TAG' && event.data.tag) {
    event.waitUntil(
      self.registration.getNotifications({ tag: event.data.tag }).then((notifications) => {
        notifications.forEach((n) => n.close());
      })
    );
  }
});
