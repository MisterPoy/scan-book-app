/// <reference lib="webworker" />
import { clientsClaim } from 'workbox-core';
import { CacheExpiration, ExpirationPlugin } from 'workbox-expiration';
import { precacheAndRoute, cleanupOutdatedCaches, createHandlerBoundToURL } from 'workbox-precaching';
import { registerRoute, NavigationRoute } from 'workbox-routing';
import { NetworkFirst } from 'workbox-strategies';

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
// statut : seules les vraies images (200) sont gardées, jamais un 404.
//
// ATTENTION : le service worker ne peut joindre que les adresses permises
// par « connect-src » (vercel.json). Un hôte absent de cette liste ferait
// échouer l'image (incident du 02/12/2026 : couvertures BnF disparues).
// N'ajouter ici que des hôtes présents dans connect-src ET qui acceptent le
// CORS. Les autres (Google Books, sans CORS) restent chargés par le
// navigateur comme avant, sans passer par ici.
const COVER_CACHE = 'kodeks-covers';
const COVER_HOSTS = ['covers.openlibrary.org', 'archive.org', 'openapi.bnf.fr'];
const coverExpiration = new CacheExpiration(COVER_CACHE, {
  maxEntries: 600,
  maxAgeSeconds: 120 * 24 * 60 * 60,
});

registerRoute(
  ({ request, url }) =>
    request.destination === 'image' &&
    COVER_HOSTS.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`)),
  async ({ request, event }) => {
    const cache = await caches.open(COVER_CACHE);
    const cached = await cache.match(request.url);
    if (cached) return cached;
    try {
      const response = await fetch(request.url, { mode: 'cors', credentials: 'omit' });
      if (response.ok) {
        const copy = response.clone();
        (event as ExtendableEvent).waitUntil(
          cache
            .put(request.url, copy)
            .then(() => coverExpiration.updateTimestamp(request.url))
            .then(() => coverExpiration.expireEntries())
            .catch(() => undefined),
        );
      }
      return response;
    } catch {
      // Pas de CORS ou réseau : chargement ordinaire, sans cache.
      return fetch(request);
    }
  }
);

// Activation immédiate du nouveau SW
self.addEventListener('activate', (event: ExtendableEvent) => {
  event.waitUntil(self.clients.claim());
});

self.skipWaiting();
