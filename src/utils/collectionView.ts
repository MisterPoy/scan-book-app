import type { ReadingStatus } from "../components/BookMetadata";
import { simplifyStatus } from "./readingStatus";

/** Champs utiles au tri et au bilan, communs à tous les livres de la collection. */
export interface ShelfBook {
  isbn: string;
  title: string;
  authors?: string[];
  addedAt?: string;
  publishedDate?: string;
  readingStatus?: ReadingStatus;
  isRead?: boolean;
  series?: string;
  volume?: string;
  readAt?: string;
}

export type CollectionSort = "recent" | "title" | "author" | "series" | "year";

export const SORT_LABELS: Record<CollectionSort, string> = {
  recent: "Ajout récent",
  title: "Titre",
  author: "Auteur",
  series: "Série et tome",
  year: "Année de parution",
};

const collator = new Intl.Collator("fr", { sensitivity: "base", numeric: true });

/** « Le Petit Prince » se range à P, « L'Étranger » à E : les articles comptent peu. */
export function sortableTitle(title: string): string {
  return title.trim().replace(/^(le |la |les |l['’]|un |une |des |the |a |an )/i, "");
}

const VOLUME_WORD = String.raw`(?:tome|t\.|vol\.?|volume|n°|#)`;
// « True beauty. [Tome 15] », « Dune, tome 2 », « Naruto vol. 3 », « One Piece T.12 ».
// Un séparateur est exigé avant le mot : « Le Chat. 3 » n'est pas « Le Cha », tome 3.
const WITH_WORD = new RegExp(String.raw`^(.+?)[\s.,:;\-–—(\[]+${VOLUME_WORD}\s*(\d{1,3})\s*[\])]?\s*$`, "i");
// « True Beauty. 16 », « One Piece, 12 », « Berserk : 4 » (séparateur obligatoire :
// « Fahrenheit 451 » n'est pas un tome 451)
const WITH_SEPARATOR = /^(.+?)\s*[.,:]\s*(\d{1,3})\s*$/;

/**
 * Série et tome lus dans le titre quand la fiche n'en donne pas :
 * « True beauty. [Tome 15] » → True beauty, 15. Renvoie null sinon.
 */
export function seriesFromTitle(title: string | undefined): { series: string; volume: string } | null {
  const text = title?.trim();
  if (!text) return null;
  const match = text.match(WITH_WORD) ?? text.match(WITH_SEPARATOR);
  if (!match) return null;
  const series = match[1].replace(/[\s.,:;\-–—([]+$/, "").trim();
  const volume = String(Number(match[2]));
  if (series.length < 2 || Number(volume) < 1) return null;
  return { series, volume };
}

/** Série et tome d'un livre : ceux de la fiche, sinon ceux lus dans le titre. */
export function seriesInfo(book: Pick<ShelfBook, "title" | "series" | "volume">): {
  series?: string;
  volume?: string;
  fromTitle: boolean;
} {
  if (book.series) return { series: book.series, volume: book.volume, fromTitle: false };
  const guess = seriesFromTitle(book.title);
  return guess ? { ...guess, volume: book.volume ?? guess.volume, fromTitle: true } : { volume: book.volume, fromTitle: false };
}

function volumeNumber(volume: string | undefined): number {
  const match = volume?.match(/\d+/);
  return match ? Number(match[0]) : Number.POSITIVE_INFINITY;
}

function lastName(authors: string[] | undefined): string {
  const first = authors?.[0]?.trim() ?? "";
  if (!first) return "￿";
  if (first.includes(",")) return first;
  const parts = first.split(/\s+/);
  return parts.length > 1 ? `${parts[parts.length - 1]} ${parts.slice(0, -1).join(" ")}` : first;
}

export function sortBooks<T extends ShelfBook>(books: T[], sort: CollectionSort): T[] {
  const copy = [...books];
  const byTitle = (a: T, b: T) => collator.compare(sortableTitle(a.title), sortableTitle(b.title));
  switch (sort) {
    case "title":
      return copy.sort(byTitle);
    case "author":
      return copy.sort((a, b) => collator.compare(lastName(a.authors), lastName(b.authors)) || byTitle(a, b));
    case "series":
      return copy.sort((a, b) => {
        const infoA = seriesInfo(a);
        const infoB = seriesInfo(b);
        const seriesA = infoA.series ?? sortableTitle(a.title);
        const seriesB = infoB.series ?? sortableTitle(b.title);
        return collator.compare(seriesA, seriesB) || volumeNumber(infoA.volume) - volumeNumber(infoB.volume) || byTitle(a, b);
      });
    case "year":
      return copy.sort((a, b) => (b.publishedDate ?? "").localeCompare(a.publishedDate ?? "") || byTitle(a, b));
    case "recent":
    default:
      return copy.sort((a, b) => (b.addedAt ?? "").localeCompare(a.addedAt ?? ""));
  }
}

export interface ReadingStats {
  total: number;
  toRead: number;
  reading: number;
  read: number;
  abandoned: number;
  /** Livres passés à « Lu » pendant l'année donnée (suivi depuis la refonte). */
  readThisYear: number;
  addedThisYear: number;
}

export function readingStats(books: ShelfBook[], year = new Date().getFullYear()): ReadingStats {
  const stats: ReadingStats = { total: books.length, toRead: 0, reading: 0, read: 0, abandoned: 0, readThisYear: 0, addedThisYear: 0 };
  const prefix = String(year);
  for (const book of books) {
    const status = simplifyStatus(book.readingStatus, book.isRead);
    if (status === "lu") stats.read += 1;
    else if (status === "en_cours") stats.reading += 1;
    else if (status === "abandonne") stats.abandoned += 1;
    else stats.toRead += 1;
    if (status === "lu" && book.readAt?.startsWith(prefix)) stats.readThisYear += 1;
    if (book.addedAt?.startsWith(prefix)) stats.addedThisYear += 1;
  }
  return stats;
}

/** Texte de recherche dans la collection : titre, auteurs, ISBN, série. */
export function matchesCollectionQuery(book: ShelfBook, query: string): boolean {
  const needle = normalize(query);
  if (!needle) return true;
  const haystack = normalize([book.title, ...(book.authors ?? []), book.isbn, book.series ?? ""].join(" "));
  return needle.split(/\s+/).every((word) => haystack.includes(word));
}

function normalize(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

export interface SeriesGroup<T extends ShelfBook> {
  series: string;
  books: T[];
  /** Numéros de tomes possédés, triés. */
  volumes: number[];
  /** Tomes manquants entre le premier (1) et le plus haut possédé. */
  missing: number[];
}

/**
 * Regroupe les livres d'une même série (nom comparé sans accents ni casse) et
 * repère les trous : avec les tomes 1, 2, 4 et 6, il manque 3 et 5.
 */
export function groupSeries<T extends ShelfBook>(books: T[]): SeriesGroup<T>[] {
  type Draft = { series: string; books: T[]; fromCatalog: boolean; volumeOf: Map<T, string | undefined> };
  const groups = new Map<string, Draft>();
  for (const book of books) {
    const info = seriesInfo(book);
    if (!info.series) continue;
    const key = normalize(info.series).replace(/\s+/g, " ");
    const group: Draft = groups.get(key) ?? { series: info.series, books: [], fromCatalog: false, volumeOf: new Map() };
    group.books.push(book);
    group.volumeOf.set(book, info.volume);
    // Le nom donné par le catalogue l'emporte sur celui lu dans un titre.
    if (!info.fromTitle && !group.fromCatalog) {
      group.series = info.series;
      group.fromCatalog = true;
    }
    groups.set(key, group);
  }
  return [...groups.values()]
    // Une série lue seulement dans les titres doit compter au moins deux livres.
    .filter((group) => group.fromCatalog || group.books.length >= 2)
    .map(({ series, books: groupBooks, volumeOf }): SeriesGroup<T> => {
      const group = { series, books: groupBooks };
      const volumes = [...new Set(group.books.map((book) => Number(volumeOf.get(book)?.match(/\d+/)?.[0])).filter((n) => Number.isFinite(n) && n > 0))].sort((a, b) => a - b);
      const highest = volumes[volumes.length - 1] ?? 0;
      const owned = new Set(volumes);
      const missing: number[] = [];
      // Au-delà de 300 tomes on ne liste plus les trous (série atypique ou numéro mal lu).
      if (highest <= 300) for (let number = 1; number < highest; number += 1) if (!owned.has(number)) missing.push(number);
      return { ...group, books: sortBooks(group.books, "series"), volumes, missing };
    })
    .sort((a, b) => b.books.length - a.books.length || collator.compare(a.series, b.series));
}
