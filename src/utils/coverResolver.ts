import { fetchBookMetadata } from "./bookApi";

/**
 * Recherche de la couverture d'un livre de la collection quand aucune image
 * n'est enregistrée : Open Library d'abord (image directe, rapide), puis le
 * moteur de catalogue (BnF, Google Books).
 *
 * - Le résultat est mémorisé sur l'appareil (lu une seule fois, gardé en
 *   mémoire vive) : une couverture déjà connue s'affiche sans attendre.
 * - Une couverture trouvée est aussi transmise à l'app (setCoverPersister),
 *   qui l'enregistre dans le livre : la recherche ne se refait plus, sur
 *   aucun appareil.
 * - Une recherche interrompue (limite d'usage, réseau) n'est retentée
 *   qu'après quelques heures, pas à chaque affichage.
 */

// v2 (02/12/2026) : oublie les « pas de couverture » notés à tort pendant
// l'incident du cache des couvertures (connect-src trop étroit).
const CACHE_KEY = "kodeks_cover_cache_v2";
const OLD_CACHE_KEYS = ["kodeks_cover_cache_v1"];
const FOUND_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const MISSING_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const RETRY_TTL_MS = 6 * 60 * 60 * 1000;
const IMAGE_TIMEOUT_MS = 8000;
const MAX_CATALOG_LOOKUPS = 3;

interface CacheEntry {
  url: string | null;
  at: number;
  /** Recherche interrompue : on retentera plus tard. */
  retry?: boolean;
}

type CoverCache = Record<string, CacheEntry>;

let memory: CoverCache | null = null;
let saveTimer: number | undefined;

function loadCache(): CoverCache {
  if (memory) return memory;
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    memory = raw ? (JSON.parse(raw) as CoverCache) : {};
    // Reprise de l'ancienne mémoire : on garde les couvertures trouvées,
    // on oublie les absences (peut-être notées à tort).
    for (const key of OLD_CACHE_KEYS) {
      const old = localStorage.getItem(key);
      if (!old) continue;
      for (const [isbn, entry] of Object.entries(JSON.parse(old) as CoverCache)) {
        if (entry.url && !memory[isbn]) memory[isbn] = entry;
      }
      localStorage.removeItem(key);
      scheduleSave();
    }
  } catch {
    memory = {};
  }
  return memory;
}

/** Écrit la mémoire sur l'appareil, une fois par rafale de résultats. */
function scheduleSave() {
  if (saveTimer !== undefined) return;
  saveTimer = window.setTimeout(() => {
    saveTimer = undefined;
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(loadCache()));
    } catch {
      // Stockage plein ou indisponible : la recherche sera simplement refaite.
    }
  }, 400);
}

export function readCachedCover(
  isbn: string,
  cache: CoverCache = loadCache(),
  now = Date.now(),
): string | null | undefined {
  const entry = cache[isbn];
  if (!entry) return undefined;
  const ttl = entry.url ? FOUND_TTL_MS : entry.retry ? RETRY_TTL_MS : MISSING_TTL_MS;
  return now - entry.at > ttl ? undefined : entry.url;
}

function saveCover(isbn: string, url: string | null, retry = false) {
  loadCache()[isbn] = retry ? { url, at: Date.now(), retry } : { url, at: Date.now() };
  scheduleSave();
}

/** À appeler quand une image mémorisée ne s'affiche plus. */
export function forgetCover(isbn: string) {
  delete loadCache()[isbn];
  scheduleSave();
}

/** Renvoie true si la couverture a été prise en charge (livre de la collection). */
type CoverPersister = (isbn: string, url: string) => boolean;
let persister: CoverPersister | null = null;
const persisted = new Set<string>();

/** L'app indique ici comment enregistrer une couverture trouvée dans le livre. */
export function setCoverPersister(next: CoverPersister | null) {
  persister = next;
}

function notifyFound(isbn: string, url: string | null) {
  if (!url || !persister || persisted.has(isbn)) return;
  if (persister(isbn, url)) persisted.add(isbn);
}

/**
 * Couverture déjà connue sur cet appareil, sans attendre : une adresse,
 * null (aucune couverture) ou undefined (pas encore cherchée).
 */
export function peekCover(isbn: string): string | null | undefined {
  const cached = readCachedCover(isbn);
  if (cached) notifyFound(isbn, cached);
  return cached;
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
    // Limite d'usage ou réseau : pas d'absence définitive, nouvel essai plus tard.
    saveCover(isbn, null, true);
    throw new Error("COVER_LOOKUP_INTERRUPTED");
  }
  return null;
}

/**
 * Renvoie l'adresse d'une couverture, ou null s'il n'y en a pas.
 * Les appels pour un même ISBN sont regroupés.
 */
export function resolveCover(isbn: string): Promise<string | null> {
  const cached = peekCover(isbn);
  if (cached !== undefined) return Promise.resolve(cached);

  const running = pending.get(isbn);
  if (running) return running;

  const promise = lookup(isbn)
    .then((url) => {
      saveCover(isbn, url);
      notifyFound(isbn, url);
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
