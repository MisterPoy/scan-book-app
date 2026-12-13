export type CatalogSource = "Google Books" | "Open Library" | "BnF";

export interface CatalogBook {
  isbn: string;
  title: string;
  authors: string[];
  publisher?: string;
  publishedDate?: string;
  description?: string;
  pageCount?: number;
  categories?: string[];
  language?: string;
  /** Série (BnF 461/225), par exemple « One piece ». */
  series?: string;
  /** Numéro dans la série, sans « tome » : « 100 ». */
  volume?: string;
  /** Collection éditoriale, par exemple « Shonen manga ». */
  collection?: string;
  thumbnail?: string;
  coverUrls: string[];
  sources: CatalogSource[];
  coverSource?: CatalogSource;
  coverRetrievedAt?: string;
}

export interface CatalogProviderStatus {
  source: CatalogSource;
  status: "ok" | "unavailable" | "not_configured";
}

export interface CatalogSearchResponse {
  books: CatalogBook[];
  providers: CatalogProviderStatus[];
}

export type CatalogSearchRequest =
  | { mode: "isbn"; isbn: string }
  | { mode: "text"; query: string; limit?: number }
  | {
      mode: "shelf";
      title: string;
      author?: string | null;
      volume?: string | null;
      series?: string | null;
      publisher?: string | null;
      limit?: number;
    };

/** Livre dont on cherche la série (bouton « Chercher les séries » de la collection). */
export interface SeriesLookupItem {
  isbn: string;
  title: string;
  author?: string | null;
}

export type SeriesSource = "BnF" | "Wikidata";

export interface SeriesLookupResult {
  isbn: string;
  series?: string;
  volume?: string;
  source?: SeriesSource;
  /** Faux si les sources n'ont pas répondu : le livre sera revérifié plus tard. */
  checked: boolean;
}

export interface SeriesLookupResponse {
  results: SeriesLookupResult[];
}

/** Série dont on cherche le nombre total de tomes. */
export interface SeriesTotalItem {
  /** Nom de la série tel qu'affiché dans la collection. */
  series: string;
  author?: string | null;
}

export interface SeriesTotalResult {
  series: string;
  /** Nombre de tomes de la série (Wikidata), absent s'il est inconnu. */
  total?: number;
  /** Faux si Wikidata n'a pas répondu : la série sera revérifiée plus tard. */
  checked: boolean;
}

export interface SeriesTotalResponse {
  results: SeriesTotalResult[];
}
