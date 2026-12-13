import {
  FirebaseIdTokenError,
  verifyFirebaseIdToken,
} from "../../src/server/firebaseIdToken.js";
import { queryCatalogProviders } from "../../src/server/catalogProviders.js";
import { lookupSeriesBatch, lookupSeriesTotals } from "../../src/server/seriesLookup.js";
import {
  SlidingWindowRateLimiter,
  TtlCache,
  getClientIp,
  type RateLimitRule,
} from "../../src/server/rateLimit.js";
import type {
  CatalogSearchRequest,
  CatalogSearchResponse,
  SeriesLookupItem,
  SeriesLookupResult,
  SeriesTotalItem,
  SeriesTotalResult,
} from "../../src/types/catalog.js";

const FIVE_MINUTES_MS = 5 * 60 * 1000;
/** Visiteur non connecté, par adresse IP. */
export const ANONYMOUS_RULE: RateLimitRule = { limit: 30, windowMs: FIVE_MINUTES_MS };
/** Tous les visiteurs non connectés réunis, par instance. */
export const ANONYMOUS_GLOBAL_RULE: RateLimitRule = { limit: 300, windowMs: FIVE_MINUTES_MS };
/** Utilisateur connecté, par compte (les scans groupés envoient une requête par ISBN). */
export const SIGNED_IN_RULE: RateLimitRule = { limit: 150, windowMs: FIVE_MINUTES_MS };

export const catalogRateLimiter = new SlidingWindowRateLimiter();
export const catalogResultCache = new TtlCache<CatalogSearchResponse>(30 * 60 * 1000, 500);
/** Séries déjà trouvées, par ISBN (une série ne change pas d'une heure à l'autre). */
export const seriesResultCache = new TtlCache<SeriesLookupResult>(6 * 60 * 60 * 1000, 2000);
/** Livres vérifiés par requête « series » : assez pour avancer, assez peu pour rester rapide. */
export const SERIES_BATCH_LIMIT = 8;
/** Nombres de tomes déjà trouvés, par série et auteur. */
export const seriesTotalCache = new TtlCache<SeriesTotalResult>(6 * 60 * 60 * 1000, 1000);
/** Séries vérifiées par requête « seriesTotals » (deux requêtes Wikidata chacune). */
export const SERIES_TOTAL_BATCH_LIMIT = 4;

interface ApiRequest {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface ApiResponse {
  setHeader(name: string, value: string): void;
  status(code: number): ApiResponse;
  json(body: unknown): void;
}

function getHeader(request: ApiRequest, name: string): string | undefined {
  const value = request.headers[name] ?? request.headers[name.toLowerCase()];
  return Array.isArray(value) ? value[0] : value;
}

function getProjectId(): string | undefined {
  return process.env.VITE_FIREBASE_PROJECT_ID || process.env.FIREBASE_PROJECT_ID;
}

function sendError(
  response: ApiResponse,
  status: number,
  code: string,
  error: string,
): void {
  response.status(status).json({ code, error });
}

function parseBody(body: unknown): Record<string, unknown> {
  if (typeof body === "string") {
    try {
      const parsed: unknown = JSON.parse(body);
      return parsed && typeof parsed === "object" ? parsed as Record<string, unknown> : {};
    } catch {
      return {};
    }
  }
  return body && typeof body === "object" ? body as Record<string, unknown> : {};
}

function cleanText(value: unknown, maxLength: number): string | null {
  if (typeof value !== "string") return null;
  const cleaned = value.replace(/\s+/g, " ").trim();
  return cleaned && cleaned.length <= maxLength ? cleaned : null;
}

/** Requête « series » : une liste de livres possédés (ISBN, titre, auteur). */
export function parseSeriesRequest(body: unknown): SeriesLookupItem[] | null {
  const value = parseBody(body);
  if (value.mode !== "series" || !Array.isArray(value.books)) return null;
  if (!value.books.length || value.books.length > SERIES_BATCH_LIMIT) return null;
  const items: SeriesLookupItem[] = [];
  for (const raw of value.books) {
    const book = parseBody(raw);
    const isbn = cleanText(book.isbn, 32)?.replace(/[^0-9X]/gi, "") || "";
    const title = cleanText(book.title, 200);
    if (!title || !(isbn.length === 10 || isbn.length === 13)) return null;
    const author = book.author == null ? null : cleanText(book.author, 120);
    items.push({ isbn, title, author });
  }
  return items;
}

/** Requête « seriesTotals » : des séries de la collection (nom, auteur). */
export function parseSeriesTotalRequest(body: unknown): SeriesTotalItem[] | null {
  const value = parseBody(body);
  if (value.mode !== "seriesTotals" || !Array.isArray(value.series)) return null;
  if (!value.series.length || value.series.length > SERIES_TOTAL_BATCH_LIMIT) return null;
  const items: SeriesTotalItem[] = [];
  for (const raw of value.series) {
    const item = parseBody(raw);
    const series = cleanText(item.series, 160);
    if (!series) return null;
    const author = item.author == null ? null : cleanText(item.author, 120);
    items.push({ series, author });
  }
  return items;
}

function parseCatalogRequest(body: unknown): CatalogSearchRequest | null {
  const value = parseBody(body);
  if (value.mode === "isbn") {
    const isbn = cleanText(value.isbn, 32)?.replace(/[^0-9X]/gi, "") || "";
    return isbn.length === 10 || isbn.length === 13 ? { mode: "isbn", isbn } : null;
  }
  if (value.mode === "text") {
    const query = cleanText(value.query, 160);
    if (!query) return null;
    const limit = typeof value.limit === "number" ? Math.min(20, Math.max(1, value.limit)) : 20;
    return { mode: "text", query, limit };
  }
  if (value.mode === "shelf") {
    const title = cleanText(value.title, 160);
    if (!title) return null;
    const author = value.author == null ? null : cleanText(value.author, 120);
    const volume = value.volume == null ? null : cleanText(value.volume, 40);
    const publisher = value.publisher == null ? null : cleanText(value.publisher, 100);
    const series = value.series == null ? null : cleanText(value.series, 160);
    const limit = typeof value.limit === "number" ? Math.min(10, Math.max(1, value.limit)) : 10;
    return { mode: "shelf", title, author, volume, series, publisher, limit };
  }
  return null;
}

export default async function handler(request: ApiRequest, response: ApiResponse) {
  response.setHeader("Cache-Control", "private, max-age=300, stale-while-revalidate=3600");

  if (request.method !== "POST") {
    response.setHeader("Allow", "POST");
    sendError(response, 405, "METHOD_NOT_ALLOWED", "Méthode non autorisée.");
    return;
  }

  // La recherche est ouverte aux visiteurs : le jeton est facultatif, mais
  // un jeton présent doit être valide (il donne droit à une limite plus large).
  const authorization = getHeader(request, "authorization");
  let userId: string | null = null;
  let isAdmin = false;

  if (authorization) {
    if (!authorization.startsWith("Bearer ")) {
      sendError(response, 401, "INVALID_TOKEN", "Votre session doit être renouvelée.");
      return;
    }

    const projectId = getProjectId();
    if (!projectId) {
      sendError(response, 503, "SERVER_NOT_CONFIGURED", "La vérification Firebase n'est pas configurée.");
      return;
    }

    try {
      const token = await verifyFirebaseIdToken(authorization.slice(7), projectId);
      userId = String(token.sub);
      isAdmin = token.admin === true;
    } catch (error) {
      if (error instanceof FirebaseIdTokenError) {
        sendError(response, 401, "INVALID_TOKEN", "Votre session doit être renouvelée.");
        return;
      }
      sendError(response, 503, "AUTH_SERVICE_UNAVAILABLE", "La vérification de session est momentanément indisponible.");
      return;
    }
  }

  // Séries des livres possédés et nombre de tomes : réservé aux comptes connectés.
  const mode = parseBody(request.body).mode;
  if (mode === "seriesTotals") {
    if (!userId) {
      sendError(response, 401, "AUTH_REQUIRED", "Authentification requise.");
      return;
    }
    const items = parseSeriesTotalRequest(request.body);
    if (!items) {
      sendError(response, 400, "INVALID_SEARCH", "Les séries à vérifier ne sont pas valides.");
      return;
    }
    const verdict = catalogRateLimiter.check(`user:${userId}`, SIGNED_IN_RULE);
    if (!verdict.allowed) {
      response.setHeader("Retry-After", String(verdict.retryAfterSeconds));
      sendError(response, 429, "RATE_LIMITED", "Beaucoup de recherches en peu de temps. Réessayez dans quelques minutes.");
      return;
    }
    const keyOf = (item: SeriesTotalItem) => `${item.series.toLowerCase()}|${(item.author ?? "").toLowerCase()}`;
    const todo = items.filter((item) => !seriesTotalCache.get(keyOf(item)));
    const fresh = todo.length ? await lookupSeriesTotals(todo) : [];
    fresh.forEach((result, index) => {
      if (result.checked) seriesTotalCache.set(keyOf(todo[index]), result);
    });
    const results = items.map(
      (item) =>
        seriesTotalCache.get(keyOf(item)) ??
        fresh[todo.indexOf(item)] ?? { series: item.series, checked: false },
    );
    response.status(200).json({ results });
    return;
  }
  if (mode === "series") {
    if (!userId) {
      sendError(response, 401, "AUTH_REQUIRED", "Authentification requise.");
      return;
    }
    const items = parseSeriesRequest(request.body);
    if (!items) {
      sendError(response, 400, "INVALID_SEARCH", "Les livres à vérifier ne sont pas valides.");
      return;
    }
    const verdict = catalogRateLimiter.check(`user:${userId}`, SIGNED_IN_RULE);
    if (!verdict.allowed) {
      response.setHeader("Retry-After", String(verdict.retryAfterSeconds));
      sendError(response, 429, "RATE_LIMITED", "Beaucoup de recherches en peu de temps. Réessayez dans quelques minutes.");
      return;
    }
    const todo = items.filter((item) => !seriesResultCache.get(item.isbn));
    const fresh = todo.length ? await lookupSeriesBatch(todo) : [];
    for (const result of fresh) if (result.checked) seriesResultCache.set(result.isbn, result);
    const results = items.map(
      (item) => seriesResultCache.get(item.isbn) ?? fresh.find((result) => result.isbn === item.isbn) ?? { isbn: item.isbn, checked: false },
    );
    response.status(200).json({ results });
    return;
  }

  const catalogRequest = parseCatalogRequest(request.body);
  if (!catalogRequest) {
    sendError(response, 400, "INVALID_SEARCH", "Les critères de recherche ne sont pas valides.");
    return;
  }

  // L'identification d'étagère est une fonction en test, réservée à
  // l'administrateur (même règle que /api/admin/shelf-scan).
  if (catalogRequest.mode === "shelf") {
    if (!userId) {
      sendError(response, 401, "AUTH_REQUIRED", "Authentification requise.");
      return;
    }
    if (!isAdmin) {
      sendError(response, 403, "ADMIN_REQUIRED", "Cette fonction est réservée à l'administrateur.");
      return;
    }
  }

  const verdicts = userId
    ? [catalogRateLimiter.check(`user:${userId}`, SIGNED_IN_RULE)]
    : [
        catalogRateLimiter.check(`ip:${getClientIp(request.headers)}`, ANONYMOUS_RULE),
        catalogRateLimiter.check("anonymous:all", ANONYMOUS_GLOBAL_RULE),
      ];
  const refused = verdicts.find((verdict) => !verdict.allowed);
  if (refused) {
    response.setHeader("Retry-After", String(refused.retryAfterSeconds));
    sendError(
      response,
      429,
      "RATE_LIMITED",
      userId
        ? "Beaucoup de recherches en peu de temps. Réessayez dans quelques minutes."
        : "Beaucoup de recherches en peu de temps. Réessayez dans quelques minutes, ou connectez-vous pour en faire davantage.",
    );
    return;
  }

  const limit = catalogRequest.mode === "isbn" ? 5 : catalogRequest.limit || 20;
  const cacheKey = JSON.stringify({ ...catalogRequest, limit });
  const cached = catalogResultCache.get(cacheKey);
  if (cached) {
    response.status(200).json(cached);
    return;
  }

  try {
    const result = await queryCatalogProviders(catalogRequest, limit);
    if (result.providers.some((provider) => provider.status === "ok")) {
      catalogResultCache.set(cacheKey, result);
    }
    response.status(200).json(result);
  } catch {
    sendError(response, 502, "CATALOG_UNAVAILABLE", "Les catalogues sont momentanément injoignables.");
  }
}
