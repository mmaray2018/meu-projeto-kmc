const SHELL_CACHE = 'kmc-vol-shell-v2';

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) =>
        cache.addAll([
          '/voluntario',
          '/manifest.webmanifest',
          '/assets/aistudio/image_1b0281c3.png',
          '/assets/aistudio/image_addb95e9.png',
        ]).catch(() => undefined)
      )
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== SHELL_CACHE)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Never intercept Vite dev modules, API endpoints, or HMR requests
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/@') ||
    url.pathname.startsWith('/src/') ||
    url.pathname.startsWith('/node_modules/')
  ) {
    return;
  }

  // Network-first (no-cache) fallback to cached shell for page navigations so iOS/Android PWAs pick up updates immediately
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(new Request(req, { cache: 'no-cache' }))
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put(req, copy)).catch(() => undefined);
          }
          return res;
        })
        .catch(() =>
          caches
            .match(req)
            .then((cached) => cached || caches.match('/voluntario') || caches.match('/'))
        )
    );
  }
});

self.addEventListener('push', (event) => {
  let payload = {
    title: 'KMC Barcelona',
    body: 'Tens um novo aviso da coordenação.',
    url: '/voluntario',
    tag: 'kmc-aviso',
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === 'object') {
        payload = {
          title: typeof parsed.title === 'string' && parsed.title ? parsed.title : payload.title,
          body: typeof parsed.body === 'string' && parsed.body ? parsed.body : payload.body,
          url: typeof parsed.url === 'string' && parsed.url.startsWith('/') ? parsed.url : '/voluntario',
          tag: typeof parsed.tag === 'string' && parsed.tag ? parsed.tag : 'kmc-aviso',
        };
      }
    } catch {
      const txt = event.data.text();
      if (txt) payload.body = txt;
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/assets/aistudio/image_1b0281c3.png',
      badge: '/assets/aistudio/image_addb95e9.png',
      tag: payload.tag,
      renotify: true,
      requireInteraction: false,
      data: { url: payload.url },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const rawUrl = event.notification && event.notification.data ? event.notification.data.url : '/voluntario';
  const safePath = typeof rawUrl === 'string' && rawUrl.startsWith('/') ? rawUrl : '/voluntario';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url.includes('/voluntario') && 'focus' in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(safePath);
      }
      return undefined;
    })
  );
});
