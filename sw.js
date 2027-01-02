'use strict';
// Incrémenter VERSION à chaque publication, même pour une modification de style.
const VERSION = '0.19.0';
const SCOPE = new URL(self.registration.scope);
const PREFIX = 'jarvis-static:' + encodeURIComponent(SCOPE.pathname) + ':';
const CACHE = PREFIX + VERSION;
const INDEX = new URL('index.html', SCOPE);
const ASSETS = new Set(
  [
    'index.html',
    'sante.html',
    'manifest.webmanifest',
    'icon-192.png',
    'icon-512.png',
    'assets/manrope.woff2',
    'assets/mono.woff2',
    'assets/crepuscule.webp',
    'assets/aurore.webp',
    'assets/alpes.webp',
    'horizon.css',
    'life.js',
    'people.js',
    'people.css',
    'supplements.js',
    'supplements.css',
    'progress.js',
    'progress.css',
    'assets/space.woff2',
    'style.css',
    'planning.css',
    'sport.css',
    'modules.css',
    'assets/fflate.js',
    'health.js',
    'auto-health.js',
    'muscle.js',
    'training.js',
    'body.js',
    'health-worker.js',
    'projection.js',
    'benfica.js',
    'kishta.css',
    'icons.js',
    'core.js',
    'reactor.js',
    'planning.js',
    'sport.js',
    'kishta.js',
    'services.js',
    'preferences.js',
    'dashboard.js',
  ].map((path) => new URL(path, SCOPE).href),
);

self.addEventListener('install', (event) => {
  // Opération atomique. Un fichier absent laisse la version précédente active.
  // Le navigateur attend la fermeture des fenêtres JARVIS avant de basculer.
  const requests = [...ASSETS].map(
    (url) =>
      new Request(url, {
        cache: 'reload',
        mode: 'same-origin',
        redirect: 'error',
      }),
  );
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(requests)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((key) => key.startsWith(PREFIX) && key !== CACHE).map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || request.headers.has('authorization') || request.headers.has('range'))
    return;
  const url = new URL(request.url);
  if (url.origin !== SCOPE.origin) return;

  // Les deux adresses de lancement utilisent la même copie de l'interface.
  // Les paramètres de navigation et les réponses des API restent hors du cache.
  const home =
    request.mode === 'navigate' && (url.pathname === SCOPE.pathname || url.pathname === INDEX.pathname);
  const key = home ? INDEX.href : url.href;
  if (!ASSETS.has(key)) return;
  event.respondWith(
    caches.match(key, { cacheName: CACHE, ignoreVary: true }).then((response) => response || fetch(request)),
  );
});

// Activation explicite depuis la page de mise à jour hors cache.
self.addEventListener('message', (event) => {
  if (event.data === 'jarvis-update' && event.source?.url === new URL('actualiser.html', SCOPE).href)
    event.waitUntil(self.skipWaiting());
});
