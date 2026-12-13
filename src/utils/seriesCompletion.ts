import type { SeriesLookupResult, SeriesTotalResult } from "../types/catalog";
import { cleanSeriesName, groupSeries, seriesInfo, type ShelfBook } from "./collectionView";
import { isPublisherCollection } from "./publisherCollections";

/** Livre de la collection avec la trace de la dernière recherche de série. */
export interface SeriesCheckedBook extends ShelfBook {
  /** Source de la série trouvée automatiquement (« BnF », « Wikidata »). */
  seriesSource?: string;
  /** Date de la dernière recherche de série : le livre n'est pas revérifié ensuite. */
  seriesCheckedAt?: string;
  /** Date de la recherche du nombre total de tomes de sa série. */
  seriesTotalCheckedAt?: string;
}

function hasUsableIsbn(isbn: string): boolean {
  const digits = isbn.replace(/[^0-9X]/gi, "");
  return digits.length === 10 || digits.length === 13;
}

/**
 * Livres dont la série ou le tome reste inconnu et qui n'ont jamais été
 * vérifiés : sans série, ou avec une série sans numéro (« La forêt sombre »).
 */
export function booksNeedingSeries<T extends SeriesCheckedBook>(books: T[]): T[] {
  return books.filter((book) => {
    if (book.seriesCheckedAt || !hasUsableIsbn(book.isbn) || !book.title?.trim()) return false;
    const info = seriesInfo(book);
    return !info.series || !info.volume;
  });
}

/**
 * Champs à enregistrer après la recherche. Ne remplace jamais une série ou un
 * tome déjà indiqués (par le catalogue, le titre ou l'utilisateur) : complète
 * seulement ce qui manque, et note la vérification pour ne pas la refaire.
 */
export function seriesPatch(
  book: SeriesCheckedBook,
  result: SeriesLookupResult,
  now = new Date().toISOString(),
): Partial<SeriesCheckedBook> | null {
  if (!result.checked) return null;
  const patch: Partial<SeriesCheckedBook> = { seriesCheckedAt: now };
  const info = seriesInfo(book);
  const storedSeries = book.series && !isPublisherCollection(book.series) ? book.series : undefined;
  const foundSeries = result.series ? cleanSeriesName(result.series) : "";
  if (foundSeries && !storedSeries && !info.series) {
    patch.series = foundSeries;
    if (result.source) patch.seriesSource = result.source;
  }
  if (result.volume && !info.volume && (patch.series || info.series)) {
    patch.volume = result.volume;
    if (result.source && !patch.seriesSource) patch.seriesSource = result.source;
  }
  return patch;
}

/** Série dont le nombre total de tomes n'a pas encore été cherché. */
export interface SeriesNeedingTotal<T> {
  series: string;
  author: string | null;
  books: T[];
}

/**
 * Séries de la collection dont aucun livre ne porte encore la vérification du
 * nombre total de tomes. Un livre ajouté plus tard à une série déjà vérifiée
 * ne relance pas la recherche : le total des autres tomes vaut pour lui.
 */
export function seriesNeedingTotal<T extends SeriesCheckedBook>(books: T[]): SeriesNeedingTotal<T>[] {
  return groupSeries(books)
    .filter((group) => !group.books.some((book) => book.seriesTotalCheckedAt))
    .map((group) => {
      const counts = new Map<string, number>();
      for (const book of group.books) {
        const author = book.authors?.[0]?.trim();
        if (author) counts.set(author, (counts.get(author) ?? 0) + 1);
      }
      const author = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
      return { series: group.series, author, books: group.books };
    });
}

/** Champs à enregistrer sur chaque livre de la série après la recherche du total. */
export function totalPatch(
  result: SeriesTotalResult,
  now = new Date().toISOString(),
): Partial<SeriesCheckedBook> | null {
  if (!result.checked) return null;
  return result.total ? { seriesTotal: result.total, seriesTotalCheckedAt: now } : { seriesTotalCheckedAt: now };
}
