import { auth } from "../firebase";
import type {
  CatalogSearchRequest,
  CatalogSearchResponse,
  SeriesLookupItem,
  SeriesLookupResponse,
  SeriesTotalItem,
  SeriesTotalResponse,
} from "../types/catalog";

interface CatalogApiErrorBody {
  code?: string;
  error?: string;
}

export class CatalogApiError extends Error {
  readonly code?: string;
  readonly status?: number;

  constructor(message: string, code?: string, status?: number) {
    super(message);
    this.name = "CatalogApiError";
    this.code = code;
    this.status = status;
  }
}

/** Vrai quand le serveur refuse la recherche parce que la limite d'usage est atteinte. */
export function isCatalogRateLimited(error: unknown): error is CatalogApiError {
  return error instanceof CatalogApiError && error.code === "RATE_LIMITED";
}

export const RATE_LIMITED_SHORT_MESSAGE = "Limite de recherches atteinte, réessayez dans quelques minutes";

/** Message à afficher à l'utilisateur après l'échec d'une recherche. */
export function catalogErrorMessage(error: unknown): string {
  if (isCatalogRateLimited(error)) {
    return error.message;
  }
  return "La recherche en ligne n'a pas abouti. Vérifiez votre connexion puis réessayez.";
}

export async function searchCatalog(
  request: CatalogSearchRequest,
): Promise<CatalogSearchResponse> {
  return postCatalog<CatalogSearchResponse>(request);
}

/** Livres envoyés par requête de recherche de séries (limite du serveur). */
export const SERIES_LOOKUP_BATCH = 8;

/** Série et tome de livres possédés, d'après la BnF puis Wikidata (compte connecté). */
export async function lookupSeries(books: SeriesLookupItem[]): Promise<SeriesLookupResponse> {
  return postCatalog<SeriesLookupResponse>({ mode: "series", books });
}

/** Séries envoyées par requête de nombre de tomes (limite du serveur). */
export const SERIES_TOTAL_BATCH = 4;

/** Nombre total de tomes de séries de la collection, d'après Wikidata (compte connecté). */
export async function lookupSeriesTotals(series: SeriesTotalItem[]): Promise<SeriesTotalResponse> {
  return postCatalog<SeriesTotalResponse>({ mode: "seriesTotals", series });
}

async function postCatalog<T>(request: unknown): Promise<T> {
  // La recherche est ouverte aux visiteurs ; un compte connecté envoie son
  // jeton pour bénéficier d'une limite d'usage plus large.
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const user = auth.currentUser;
  if (user) {
    headers.Authorization = `Bearer ${await user.getIdToken()}`;
  }

  const response = await fetch("/api/catalog/search", {
    method: "POST",
    headers,
    body: JSON.stringify(request),
  });

  if (!response.ok) {
    let body: CatalogApiErrorBody = {};
    try {
      body = (await response.json()) as CatalogApiErrorBody;
    } catch {
      // La plateforme peut produire une erreur sans corps JSON.
    }
    throw new CatalogApiError(
      body.error || "La recherche dans les catalogues n'a pas abouti.",
      body.code,
      response.status,
    );
  }

  return (await response.json()) as T;
}
