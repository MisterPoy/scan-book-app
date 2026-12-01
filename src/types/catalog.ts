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
      publisher?: string | null;
      limit?: number;
    };
