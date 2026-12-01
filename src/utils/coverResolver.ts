import { fetchBookMetadata } from "./bookApi";

/**
 * Recherche de la couverture d'un livre de la collection quand aucune image
 * n'est enregistrée : Open Library d'abord (image directe, rapide), puis le
 * moteur de catalogue (BnF, Google Books). Le résultat est mémorisé sur
 * l'appareil pour ne pas refaire la recherche à chaque affichage.
 */

const CACHE_KEY = "kodeks_cover_cache_v1";
const FOUND_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const MISSING_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const IMAGE_TIMEOUT_MS = 8000;
const MAX_CATALOG_LOOKUPS = 3;

interface CacheEntry {
  url: string | null;
  at: number;
}

type CoverCache = Record<string, CacheEntry>;

export function readCachedCover(
  isbn: string,
  cache: CoverCache = loadCache(),
  now = Date.now(),
): string | null | undefined {
  const entry = cache[isbn];
  if (!entry) return undefined;
  const ttl = entry.url ? FOUND_TTL_MS : MISSING_TTL_MS;
  return now - entry.at > ttl ? undefined : entry.url;
}

function loadCache(): CoverCache {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? (JSON.parse(raw) as CoverCache) : {};
  } catch {
    return {};
  }
}

function saveCover(isbn: string, url: string | null) {
  try {
    const cache = loadCache();
    cache[isbn] = { url, at: Date.now() };
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Stockage plein ou indisponible : la recherche sera simplement refaite.
  }
}

/** À appeler quand une image mémorisée ne s'affiche plus. */
export function forgetCover(isbn: string) {
  try {
    const cache = loadCache();
    delete cache[isbn];
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Rien à faire.
  }
}

export function isUsableIsbn(isbn: string | undefined): isbn is string {
  return !!isbn && /^(\d{9}[\dX]|\d{13})$/i.test(isbn);
}

/** Vérifie qu'une adresse donne une vraie image (pas un pixel vide). */
export function probeImage(url: string, timeoutMs = IMAGE_TIMEOUT_MS): Promise<boolean> {
  return new Promise((resolve) => {
    const image = new Image();
    const timer = window.setTimeout(() => finish(false), timeoutMs);
    function finish(ok: boolean) {
      window.clearTimeout(timer);
      image.onload = null;
      image.onerror = null;
      resolve(ok);
    }
    image.onload = () => finish(image.naturalWidth > 1 && image.naturalHeight > 1);
    image.onerror = () => finish(false);
    image.src = url;
  });
}

// Recherches catalogue limitées à quelques-unes en parallèle, pour rester
// loin de la limite d'usage du serveur.
let activeLookups = 0;
const waiting: Array<() => void> = [];

async function withLookupSlot<T>(task: () => Promise<T>): Promise<T> {
  if (activeLookups >= MAX_CATALOG_LOOKUPS) {
    await new Promise<void>((resolve) => waiting.push(resolve));
  }
  activeLookups += 1;
  try {
    return await task();
  } finally {
    activeLookups -= 1;
    waiting.shift()?.();
  }
}

const pending = new Map<string, Promise<string | null>>();

async function lookup(isbn: string): Promise<string | null> {
  const openLibrary = `https://covers.openlibrary.org/b/isbn/${isbn}-M.jpg?default=false`;
  if (await probeImage(openLibrary)) return openLibrary;

  if (typeof navigator !== "undefined" && !navigator.onLine) return null;

  try {
    const metadata = await withLookupSlot(() => fetchBookMetadata(isbn));
    const thumbnail = metadata?.thumbnail;
    if (thumbnail && (await probeImage(thumbnail))) return thumbnail;
  } catch {
    // Limite d'usage ou réseau : on n'enregistre pas d'absence définitive.
    throw new Error("COVER_LOOKUP_INTERRUPTED");
  }
  return null;
}

/**
 * Renvoie l'adresse d'une couverture, ou null s'il n'y en a pas.
 * Les appels pour un même ISBN sont regroupés.
 */
export function resolveCover(isbn: string): Promise<string | null> {
  const cached = readCachedCover(isbn);
  if (cached !== undefined) return Promise.resolve(cached);

  const running = pending.get(isbn);
  if (running) return running;

  const promise = lookup(isbn)
    .then((url) => {
      saveCover(isbn, url);
      return url;
    })
    .catch(() => null)
    .finally(() => pending.delete(isbn));
  pending.set(isbn, promise);
  return promise;
}

const COVER_SKINS = [
  { background: "#1f1d1a", text: "#f3f0e8" },
  { background: "#9e2c17", text: "#fff7f0" },
  { background: "#1f3a33", text: "#e9efe6" },
  { background: "#e6dfcf", text: "#1f1d1a" },
  { background: "#1e2b45", text: "#eef0f4" },
  { background: "#8a6420", text: "#fff8ea" },
  { background: "#5a2330", text: "#f6e9ea" },
] as const;

/** Couleurs de la couverture composée, toujours les mêmes pour un titre donné. */
export function coverSkin(title: string) {
  let hash = 0;
  for (const char of title) hash = (hash * 31 + (char.codePointAt(0) ?? 0)) >>> 0;
  return COVER_SKINS[hash % COVER_SKINS.length];
}
