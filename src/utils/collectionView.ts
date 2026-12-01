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
        const seriesA = a.series ?? sortableTitle(a.title);
        const seriesB = b.series ?? sortableTitle(b.title);
        return collator.compare(seriesA, seriesB) || volumeNumber(a.volume) - volumeNumber(b.volume) || byTitle(a, b);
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
  const groups = new Map<string, SeriesGroup<T>>();
  for (const book of books) {
    if (!book.series) continue;
    const key = normalize(book.series);
    const group = groups.get(key) ?? { series: book.series, books: [], volumes: [], missing: [] };
    group.books.push(book);
    groups.set(key, group);
  }
  return [...groups.values()]
    .map((group) => {
      const volumes = [...new Set(group.books.map((book) => Number(book.volume?.match(/\d+/)?.[0])).filter((n) => Number.isFinite(n) && n > 0))].sort((a, b) => a - b);
      const highest = volumes[volumes.length - 1] ?? 0;
      const owned = new Set(volumes);
      const missing: number[] = [];
      // Au-delà de 300 tomes on ne liste plus les trous (série atypique ou numéro mal lu).
      if (highest <= 300) for (let number = 1; number < highest; number += 1) if (!owned.has(number)) missing.push(number);
      return { ...group, books: sortBooks(group.books, "series"), volumes, missing };
    })
    .sort((a, b) => b.books.length - a.books.length || collator.compare(a.series, b.series));
}
