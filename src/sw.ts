/// <reference lib="webworker" />
import { clientsClaim } from 'workbox-core';
import { ExpirationPlugin } from 'workbox-expiration';
import { precacheAndRoute, cleanupOutdatedCaches, createHandlerBoundToURL } from 'workbox-precaching';
import { registerRoute, NavigationRoute } from 'workbox-routing';
import { CacheFirst, NetworkFirst } from 'workbox-strategies';
import { CacheableResponsePlugin } from 'workbox-cacheable-response';

declare const self: ServiceWorkerGlobalScope;

// Prendre le contrôle immédiatement
clientsClaim();

// Nettoyer les anciens caches
cleanupOutdatedCaches();

// Precache des assets générés par Vite
precacheAndRoute(self.__WB_MANIFEST);

// Route de navigation avec fallback
const handler = createHandlerBoundToURL('/index.html');
const navigationRoute = new NavigationRoute(handler, {
  denylist: [/^\/_/, /\/[^/?]+\.[^/]+$/],
});
registerRoute(navigationRoute);

// SUPPRIMÉ : Cache stratégique pour OpenLibrary covers
// Générait trop d'erreurs "Uncaught (in promise) no-response" pour les ISBN sans couverture (404)
// Les images OpenLibrary seront chargées normalement via le navigateur sans passer par le SW
// OpenLibrary a ses propres headers de cache HTTP, pas besoin de caching côté SW

// Cache pour Google Books API
registerRoute(
  ({ url }) => url.origin === 'https://www.googleapis.com' && url.pathname.includes('/books/'),
  new NetworkFirst({
    cacheName: 'google-books-api',
    plugins: [
      new ExpirationPlugin({
        maxEntries: 50,
        maxAgeSeconds: 24 * 60 * 60, // 1 jour
      }),
    ],
  })
);

// Couvertures des livres : gardées sur l'appareil (affichage immédiat, même
// hors ligne). La requête est refaite en mode CORS pour connaître le vrai
// statut : seules les vraies images (200) sont gardées, jamais un 404. Si le
// service ne permet pas le CORS, l'image est chargée comme avant, sans cache.
const COVER_HOSTS = [
  'covers.openlibrary.org',
  'archive.org',
  'books.google.com',
  'books.googleusercontent.com',
  'openapi.bnf.fr',
];
registerRoute(
  ({ request, url }) =>
    request.destination === 'image' &&
    COVER_HOSTS.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`)),
  new CacheFirst({
    cacheName: 'kodeks-covers',
    plugins: [
      {
        requestWillFetch: async ({ request }) =>
          new Request(request.url, { mode: 'cors', credentials: 'omit' }),
        handlerDidError: async ({ request }) => fetch(request),
      },
      new CacheableResponsePlugin({ statuses: [200] }),
      new ExpirationPlugin({
        maxEntries: 600,
        maxAgeSeconds: 120 * 24 * 60 * 60,
        purgeOnQuotaError: true,
      }),
    ],
  })
);

// Activation immédiate du nouveau SW
self.addEventListener('activate', (event: ExtendableEvent) => {
  event.waitUntil(self.clients.claim());
});

self.skipWaiting();
