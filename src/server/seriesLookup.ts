import type { SeriesLookupItem, SeriesLookupResult, SeriesTotalItem, SeriesTotalResult } from "../types/catalog.js";
import { fetchBnfRecords } from "./catalogProviders.js";
import { findSeriesOnWikidata } from "./wikidataSeries.js";
import { findSeriesTotal } from "./wikidataSeriesTotal.js";

/** Livres traités en même temps : Wikidata demande peu de requêtes simultanées. */
const CONCURRENCY = 3;

// Même règle que la collection (utils/collectionView) : sans accents, articles
// ni « cycle », « saga »… Copiée ici pour garder le serveur indépendant du front.
const GENERIC = new Set(["le", "la", "les", "l", "the", "a", "de", "du", "des", "d", "of", "cycle", "saga", "serie", "series", "trilogie", "trilogy", "chronicles", "chroniques"]);

function seriesKey(name: string): string {
  const words = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().split(" ");
  const kept = words.filter((word) => word && !GENERIC.has(word));
  return (kept.length ? kept : words).join(" ");
}

function sameSeries(left: string, right: string): boolean {
  const a = seriesKey(left);
  const b = seriesKey(right);
  return a === b || ` ${a} `.includes(` ${b} `) || ` ${b} `.includes(` ${a} `);
}

/**
 * Série et tome d'un livre déjà possédé : la notice BnF de son ISBN d'abord,
 * puis Wikidata pour ce qu'elle ne dit pas (série absente, ou tome manquant
 * comme pour « La forêt sombre »).
 */
export async function lookupSeries(item: SeriesLookupItem): Promise<SeriesLookupResult> {
  let anySourceAnswered = false;
  let series: string | undefined;
  let volume: string | undefined;

  try {
    const records = await fetchBnfRecords({ mode: "isbn", isbn: item.isbn }, 3);
    if (records) {
      anySourceAnswered = true;
      // La notice de cet ISBN d'abord (la recherche BnF est approchée).
      const isbn = item.isbn.replace(/[^0-9X]/gi, "");
      const record = records.find((book) => book.series && book.isbn.endsWith(isbn.slice(-9, -1))) ?? records.find((book) => book.series);
      series = record?.series;
      volume = record?.volume?.match(/\d+/)?.[0];
    }
  } catch {
    // BnF injoignable : Wikidata peut encore répondre.
  }
  if (series && volume) return { isbn: item.isbn, series, volume, source: "BnF", checked: true };

  try {
    const match = await findSeriesOnWikidata(item);
    anySourceAnswered = true;
    if (match && series && sameSeries(series, match.series)) {
      // Nom de la BnF, rang de Wikidata.
      return { isbn: item.isbn, series, volume: match.volume, source: "BnF", checked: true };
    }
    if (match && !series) {
      return { isbn: item.isbn, series: match.series, volume: match.volume, source: "Wikidata", checked: true };
    }
  } catch {
    // Wikidata injoignable ou trop lent.
  }
  if (series) return { isbn: item.isbn, series, volume, source: "BnF", checked: true };
  return { isbn: item.isbn, checked: anySourceAnswered };
}

async function inParallel<I, R>(items: I[], concurrency: number, task: (item: I) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await task(items[index]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  return results;
}

export function lookupSeriesBatch(items: SeriesLookupItem[]): Promise<SeriesLookupResult[]> {
  return inParallel(items, CONCURRENCY, lookupSeries);
}

/** Nombre total de tomes de chaque série (Wikidata), deux séries à la fois. */
export function lookupSeriesTotals(items: SeriesTotalItem[]): Promise<SeriesTotalResult[]> {
  return inParallel(items, 2, async (item) => {
    try {
      const total = await findSeriesTotal({ name: item.series, author: item.author });
      return { series: item.series, total, checked: true };
    } catch {
      return { series: item.series, checked: false };
    }
  });
}
