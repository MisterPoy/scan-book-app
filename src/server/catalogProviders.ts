import type {
  CatalogBook,
  CatalogProviderStatus,
  CatalogSearchRequest,
  CatalogSource,
} from "../types/catalog.js";
import { scoreSearchResult } from "../utils/searchRanking.js";

const GOOGLE_BOOKS_ENDPOINT = "https://www.googleapis.com/books/v1/volumes";
const OPEN_LIBRARY_SEARCH_ENDPOINT = "https://openlibrary.org/search.json";
const OPEN_LIBRARY_BOOKS_ENDPOINT = "https://openlibrary.org/api/books";
const BNF_SRU_ENDPOINT = "https://catalogue.bnf.fr/api/SRU";
const BNF_COVER_ENDPOINT =
  "https://openapi.bnf.fr/couverture/image/image/recupererImage";
const OPEN_LIBRARY_COVER_ENDPOINT = "https://covers.openlibrary.org/b/isbn";
const PROVIDER_TIMEOUT_MS = 7_000;
const IMAGE_PROBE_TIMEOUT_MS = 3_000;
/**
 * Nombre maximal de couvertures de secours cherchées par requête. Open Library
 * limite les couvertures par ISBN à 100 requêtes / 5 min par adresse IP :
 * au-delà, la recherche aboutit simplement sans couverture supplémentaire.
 */
const MAX_FALLBACK_COVER_LOOKUPS = 12;

interface ProviderResult {
  books: CatalogBook[];
  status: CatalogProviderStatus;
}

interface GoogleVolumeInfo {
  title?: string;
  authors?: string[];
  publisher?: string;
  publishedDate?: string;
  description?: string;
  pageCount?: number;
  categories?: string[];
  language?: string;
  imageLinks?: { thumbnail?: string };
  industryIdentifiers?: Array<{ type?: string; identifier?: string }>;
}

interface OpenLibraryDocument {
  title?: string;
  author_name?: string[];
  publisher?: string[];
  first_publish_year?: number;
  isbn?: string[];
  cover_i?: number;
  number_of_pages_median?: number;
  subject?: string[];
  language?: string[];
}

function normalizeIsbn(value = ""): string {
  return value.replace(/[^0-9X]/gi, "").toUpperCase();
}

function forceHttps(value: string | undefined): string | undefined {
  return value?.replace(/^http:\/\//i, "https://");
}

function cleanCqlValue(value: string): string {
  return value.replace(/["\\]+/g, " ").replace(/\s+/g, " ").trim();
}

function decodeXml(value = ""): string {
  return value
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) =>
      String.fromCodePoint(Number.parseInt(code, 16)),
    )
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .trim();
}

function xmlValues(record: string, field: string): string[] {
  const pattern = new RegExp(`<dc:${field}>([\\s\\S]*?)<\\/dc:${field}>`, "g");
  return [...record.matchAll(pattern)]
    .map((match) => decodeXml(match[1].replace(/<[^>]+>/g, " ")))
    .filter(Boolean);
}

function extractIsbn(values: string[]): string | null {
  const identifiers = values
    .flatMap((value) => value.match(/(?:ISBN\s*)?([0-9X -]{10,20})/gi) || [])
    .map(normalizeIsbn)
    .filter((value) => value.length === 10 || value.length === 13);
  return identifiers.find((value) => value.length === 13) || identifiers[0] || null;
}

function cleanBnfTitle(value: string): string {
  return value.split(/\s+\/\s+/)[0].trim();
}

function cleanBnfAuthor(value: string): string {
  return value
    .replace(/\s*\([^)]*\)\s*/g, " ")
    .replace(/\.\s*(Auteur du texte|Illustrateur|Traducteur).*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

async function fetchWithTimeout(
  url: URL | string,
  init: RequestInit = {},
  timeoutMs = PROVIDER_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
}

function emptyStatus(
  source: CatalogSource,
  status: CatalogProviderStatus["status"],
): ProviderResult {
  return { books: [], status: { source, status } };
}

function googleApiKey(): string | undefined {
  return (
    process.env.GOOGLE_BOOKS_API_KEY || process.env.VITE_GOOGLE_BOOKS_API_KEY
  )?.trim() || undefined;
}

function googleQuery(request: CatalogSearchRequest): string {
  if (request.mode === "isbn") return `isbn:${normalizeIsbn(request.isbn)}`;
  if (request.mode === "shelf") {
    const title = [request.title, request.volume].filter(Boolean).join(" ");
    return [`intitle:${title}`, request.author ? `inauthor:${request.author}` : ""]
      .filter(Boolean)
      .join(" ");
  }
  return request.query;
}

export async function searchGoogleBooks(
  request: CatalogSearchRequest,
  limit: number,
): Promise<ProviderResult> {
  const apiKey = googleApiKey();
  if (!apiKey) return emptyStatus("Google Books", "not_configured");

  try {
    const url = new URL(GOOGLE_BOOKS_ENDPOINT);
    url.searchParams.set("q", googleQuery(request));
    url.searchParams.set("maxResults", String(Math.min(40, limit)));
    url.searchParams.set("printType", "books");
    url.searchParams.set("key", apiKey);
    const response = await fetchWithTimeout(url);
    if (!response.ok) return emptyStatus("Google Books", "unavailable");
    const data = (await response.json()) as {
      items?: Array<{ id?: string; volumeInfo?: GoogleVolumeInfo }>;
    };
    const books = (data.items || []).flatMap((item): CatalogBook[] => {
      const info = item.volumeInfo;
      const isbn = extractIsbn(
        (info?.industryIdentifiers || []).map((identifier) => identifier.identifier || ""),
      );
      if (!info?.title || !isbn) return [];
      const thumbnail = forceHttps(info.imageLinks?.thumbnail);
      return [{
        isbn,
        title: info.title,
        authors: info.authors || [],
        publisher: info.publisher,
        publishedDate: info.publishedDate,
        description: info.description,
        pageCount: info.pageCount,
        categories: info.categories,
        language: info.language,
        thumbnail,
        coverUrls: thumbnail ? [thumbnail] : [],
        sources: ["Google Books"],
        coverSource: thumbnail ? "Google Books" : undefined,
      }];
    });
    return { books, status: { source: "Google Books", status: "ok" } };
  } catch {
    return emptyStatus("Google Books", "unavailable");
  }
}

function openLibraryHeaders(): HeadersInit {
  const contact = process.env.CATALOG_CONTACT_EMAIL?.trim();
  return {
    Accept: "application/json",
    "User-Agent": contact ? `Kodeks/1.0 (${contact})` : "Kodeks/1.0",
  };
}

async function searchOpenLibraryByIsbn(isbn: string): Promise<CatalogBook[]> {
  const normalizedIsbn = normalizeIsbn(isbn);
  const url = new URL(OPEN_LIBRARY_BOOKS_ENDPOINT);
  url.searchParams.set("bibkeys", `ISBN:${normalizedIsbn}`);
  url.searchParams.set("format", "json");
  url.searchParams.set("jscmd", "data");
  const response = await fetchWithTimeout(url, { headers: openLibraryHeaders() });
  if (!response.ok) throw new Error("OPEN_LIBRARY_UNAVAILABLE");
  const data = (await response.json()) as Record<string, {
    title?: string;
    authors?: Array<{ name?: string }>;
    publishers?: Array<{ name?: string }>;
    publish_date?: string;
    notes?: string;
    subtitle?: string;
    number_of_pages?: number;
    subjects?: Array<{ name?: string } | string>;
    cover?: { medium?: string; small?: string };
  }>;
  const info = data[`ISBN:${normalizedIsbn}`];
  if (!info?.title) return [];
  const thumbnail = forceHttps(info.cover?.medium || info.cover?.small);
  return [{
    isbn: normalizedIsbn,
    title: info.title,
    authors: info.authors?.map((author) => author.name).filter(Boolean) as string[] || [],
    publisher: info.publishers?.[0]?.name,
    publishedDate: info.publish_date,
    description: info.notes || info.subtitle,
    pageCount: info.number_of_pages,
    categories: info.subjects
      ?.map((subject) => typeof subject === "string" ? subject : subject.name)
      .filter(Boolean) as string[] | undefined,
    thumbnail,
    coverUrls: thumbnail ? [thumbnail] : [],
    sources: ["Open Library"],
    coverSource: thumbnail ? "Open Library" : undefined,
  }];
}

async function searchOpenLibraryByText(
  request: Exclude<CatalogSearchRequest, { mode: "isbn" }>,
  limit: number,
): Promise<CatalogBook[]> {
  const url = new URL(OPEN_LIBRARY_SEARCH_ENDPOINT);
  if (request.mode === "shelf") {
    url.searchParams.set("title", [request.title, request.volume].filter(Boolean).join(" "));
    if (request.author) url.searchParams.set("author", request.author);
  } else {
    url.searchParams.set("q", request.query);
  }
  url.searchParams.set("limit", String(limit));
  url.searchParams.set(
    "fields",
    "key,title,author_name,publisher,first_publish_year,isbn,cover_i,number_of_pages_median,subject,language",
  );
  const response = await fetchWithTimeout(url, { headers: openLibraryHeaders() });
  if (!response.ok) throw new Error("OPEN_LIBRARY_UNAVAILABLE");
  const data = (await response.json()) as { docs?: OpenLibraryDocument[] };
  return (data.docs || []).flatMap((document): CatalogBook[] => {
    const isbn = extractIsbn(document.isbn || []);
    if (!document.title || !isbn) return [];
    const thumbnail = document.cover_i
      ? `https://covers.openlibrary.org/b/id/${document.cover_i}-M.jpg`
      : undefined;
    return [{
      isbn,
      title: document.title,
      authors: document.author_name || [],
      publisher: document.publisher?.[0],
      publishedDate: document.first_publish_year?.toString(),
      pageCount: document.number_of_pages_median,
      categories: document.subject?.slice(0, 12),
      language: document.language?.[0],
      thumbnail,
      coverUrls: thumbnail ? [thumbnail] : [],
      sources: ["Open Library"],
      coverSource: thumbnail ? "Open Library" : undefined,
    }];
  });
}

export async function searchOpenLibrary(
  request: CatalogSearchRequest,
  limit: number,
): Promise<ProviderResult> {
  try {
    const books = request.mode === "isbn"
      ? await searchOpenLibraryByIsbn(request.isbn)
      : await searchOpenLibraryByText(request, limit);
    return { books, status: { source: "Open Library", status: "ok" } };
  } catch {
    return emptyStatus("Open Library", "unavailable");
  }
}

function bnfQuery(request: CatalogSearchRequest): string {
  if (request.mode === "isbn") {
    return `bib.fuzzyISBN all "${cleanCqlValue(normalizeIsbn(request.isbn))}"`;
  }
  if (request.mode === "shelf") {
    const searchedTitle = [request.title, request.volume].filter(Boolean).join(" ");
    const title = `bib.title all "${cleanCqlValue(searchedTitle)}"`;
    const author = request.author
      ? ` and bib.author all "${cleanCqlValue(request.author)}"`
      : "";
    return `(${title}${author}) and bib.doctype any "a"`;
  }
  return `(bib.anywhere all "${cleanCqlValue(request.query)}") and bib.doctype any "a"`;
}

function parseBnfBooks(xml: string): CatalogBook[] {
  return [...xml.matchAll(/<srw:recordData>([\s\S]*?)<\/srw:recordData>/g)]
    .flatMap((match): CatalogBook[] => {
      const record = match[1];
      const isbn = extractIsbn(xmlValues(record, "identifier"));
      const rawTitle = xmlValues(record, "title")[0];
      if (!isbn || !rawTitle) return [];
      return [{
        isbn,
        title: cleanBnfTitle(rawTitle),
        authors: xmlValues(record, "creator").map(cleanBnfAuthor).filter(Boolean),
        publisher: xmlValues(record, "publisher")[0],
        publishedDate: xmlValues(record, "date")[0],
        description: xmlValues(record, "description")[0],
        categories: xmlValues(record, "subject").slice(0, 12),
        language: xmlValues(record, "language")[0],
        coverUrls: [],
        sources: ["BnF"],
      }];
    });
}

/** Vérifie qu'une adresse renvoie bien une image, sans télécharger le corps. */
async function probeImage(url: URL | string): Promise<boolean> {
  try {
    // Une couverture qui tarde ne doit pas retarder toute la recherche.
    const response = await fetchWithTimeout(url, { headers: { Accept: "image/*" } }, IMAGE_PROBE_TIMEOUT_MS);
    const contentType = response.headers.get("content-type") || "";
    const exists = response.ok && contentType.toLowerCase().startsWith("image/");
    await response.body?.cancel();
    return exists;
  } catch {
    return false;
  }
}

export function bnfCoverUrl(isbn: string): string {
  const url = new URL(BNF_COVER_ENDPOINT);
  const normalizedIsbn = normalizeIsbn(isbn);
  url.searchParams.set(normalizedIsbn.length === 13 ? "EAN" : "ISBN", normalizedIsbn);
  url.searchParams.set("couverture", "1");
  url.searchParams.set("taille", "originale");
  url.searchParams.set("largeur", "600");
  url.searchParams.set("hauteur", "900");
  return url.toString();
}

/** `default=false` : Open Library répond 404 au lieu d'une image vide. */
export function openLibraryIsbnCoverUrl(isbn: string): string {
  return `${OPEN_LIBRARY_COVER_ENDPOINT}/${normalizeIsbn(isbn)}-M.jpg?default=false`;
}

async function findBnfCover(isbn: string): Promise<string | null> {
  const url = bnfCoverUrl(isbn);
  return (await probeImage(url)) ? url : null;
}

async function addBnfCovers(books: CatalogBook[]): Promise<CatalogBook[]> {
  let nextIndex = 0;
  const results = [...books];
  async function worker(): Promise<void> {
    while (nextIndex < results.length) {
      const index = nextIndex;
      nextIndex += 1;
      const cover = await findBnfCover(results[index].isbn);
      if (cover) {
        results[index] = {
          ...results[index],
          thumbnail: cover,
          coverUrls: [cover],
          coverSource: "BnF",
          coverRetrievedAt: new Date().toISOString().slice(0, 10),
        };
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, results.length) }, () => worker()));
  return results;
}

export async function searchBnf(
  request: CatalogSearchRequest,
  limit: number,
): Promise<ProviderResult> {
  try {
    const url = new URL(BNF_SRU_ENDPOINT);
    url.searchParams.set("version", "1.2");
    url.searchParams.set("operation", "searchRetrieve");
    url.searchParams.set("recordSchema", "dublincore");
    url.searchParams.set("maximumRecords", String(limit));
    url.searchParams.set("query", bnfQuery(request));
    const response = await fetchWithTimeout(url, { headers: { Accept: "text/xml" } });
    if (!response.ok) return emptyStatus("BnF", "unavailable");
    const books = parseBnfBooks(await response.text()).slice(0, limit);
    return {
      books: await addBnfCovers(books),
      status: { source: "BnF", status: "ok" },
    };
  } catch {
    return emptyStatus("BnF", "unavailable");
  }
}

function unique(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))];
}

export function mergeCatalogResults(results: ProviderResult[]): CatalogBook[] {
  const merged = new Map<string, CatalogBook>();
  for (const result of results) {
    for (const candidate of result.books) {
      const isbn = normalizeIsbn(candidate.isbn);
      const current = merged.get(isbn);
      if (!current) {
        merged.set(isbn, { ...candidate, isbn });
        continue;
      }
      const coverUrls = unique([...current.coverUrls, ...candidate.coverUrls]);
      merged.set(isbn, {
        isbn,
        title: current.title || candidate.title,
        authors: current.authors.length ? current.authors : candidate.authors,
        publisher: current.publisher || candidate.publisher,
        publishedDate: current.publishedDate || candidate.publishedDate,
        description: current.description || candidate.description,
        pageCount: current.pageCount || candidate.pageCount,
        categories: unique([...(current.categories || []), ...(candidate.categories || [])]),
        language: current.language || candidate.language,
        thumbnail: coverUrls[0],
        coverUrls,
        sources: unique([...current.sources, ...candidate.sources]) as CatalogSource[],
        coverSource: current.coverSource || candidate.coverSource,
        coverRetrievedAt: current.coverRetrievedAt || candidate.coverRetrievedAt,
      });
    }
  }
  return [...merged.values()];
}

/**
 * Pour les livres restés sans image après la fusion, essaie une couverture
 * par ISBN : Open Library d'abord, puis la BnF si elle n'a pas déjà été
 * interrogée pour ce livre. Seules les images vérifiées sont conservées.
 */
export async function addFallbackCovers(
  books: CatalogBook[],
  maxLookups = MAX_FALLBACK_COVER_LOOKUPS,
): Promise<CatalogBook[]> {
  const results = [...books];
  const pending = results
    .map((book, index) => ({ book, index }))
    .filter(({ book }) => !book.thumbnail)
    .slice(0, maxLookups);
  let nextIndex = 0;
  const today = new Date().toISOString().slice(0, 10);

  async function worker(): Promise<void> {
    while (nextIndex < pending.length) {
      const { book, index } = pending[nextIndex];
      nextIndex += 1;

      const candidates: Array<{ url: string; source: CatalogSource }> = [
        { url: openLibraryIsbnCoverUrl(book.isbn), source: "Open Library" },
      ];
      if (!book.sources.includes("BnF")) {
        candidates.push({ url: bnfCoverUrl(book.isbn), source: "BnF" });
      }

      for (const candidate of candidates) {
        if (await probeImage(candidate.url)) {
          results[index] = {
            ...book,
            thumbnail: candidate.url,
            coverUrls: [candidate.url],
            coverSource: candidate.source,
            coverRetrievedAt: today,
          };
          break;
        }
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(4, pending.length) }, () => worker()));
  return results;
}

export async function queryCatalogProviders(
  request: CatalogSearchRequest,
  limit: number,
): Promise<{ books: CatalogBook[]; providers: CatalogProviderStatus[] }> {
  const results = await Promise.all([
    searchBnf(request, limit),
    searchGoogleBooks(request, limit),
    searchOpenLibrary(request, limit),
  ]);
  let merged = mergeCatalogResults(results);
  if (request.mode === "text") {
    // Classer avant de chercher les couvertures de secours, pour qu'elles
    // profitent aux résultats que l'utilisateur verra en premier.
    const scored = merged.map((book) => ({
      book,
      score: scoreSearchResult(
        { ...book, imageLinks: book.thumbnail ? { thumbnail: book.thumbnail } : undefined },
        request.query,
      ),
    }));
    merged = scored.sort((left, right) => right.score - left.score).map(({ book }) => book);
  }
  merged = merged.slice(0, limit * 3);
  return {
    books: await addFallbackCovers(merged),
    providers: results.map((result) => result.status),
  };
}
