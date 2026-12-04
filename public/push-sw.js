/* AG BATTLE Service Worker Push & Notification Click Handler */
/* Loaded by Workbox via importScripts in vite.config.ts */

self.addEventListener('push', (event) => {
  let payload = {};
  if (event.data) {
    try {
      payload = event.data.json();
    } catch {
      payload = {
        title: 'AG BATTLE',
        body: event.data.text(),
      };
    }
  }

  const notificationData = payload.notification || payload.data || payload;
  const title = String(notificationData.title || 'AG BATTLE Alert');
  const body = String(
    notificationData.body || notificationData.message || 'New tournament update available.'
  );
  const icon = String(notificationData.icon || '/pwa-192x192.png');
  const badge = String(notificationData.badge || '/pwa-192x192.png');
  const tag = String(notificationData.tag || `agbattle-${Date.now()}`);
  const url = String((payload.data && payload.data.url) || notificationData.url || '/');

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon,
      badge,
      tag,
      renotify: true,
      requireInteraction: false,
      vibrate: [200, 100, 200],
      timestamp: Date.now(),
      data: {
        url,
        notificationId: notificationData.notificationId || '',
      },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl =
    (event.notification && event.notification.data && event.notification.data.url) || '/';

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if ('focus' in client) {
            client.postMessage({
              type: 'AG_NOTIFICATION_CLICKED',
              data: event.notification.data || {},
            });
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      })
  );
});
