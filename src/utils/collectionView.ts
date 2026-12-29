import type { ReadingStatus } from "../components/BookMetadata";
import { isPublisherCollection } from "./publisherCollections";
import { simplifyStatus } from "./readingStatus";
import { yearOf } from "./searchQuery";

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
  /** Nombre total de tomes de la série, d'après Wikidata. */
  seriesTotal?: number;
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

// Numéro en chiffres ou en chiffres romains (« Tome II »).
const NUMBER = String.raw`(\d{1,3}|[IVXL]{1,6})`;
// Après le numéro : rien, ou un sous-titre annoncé par une ponctuation
// (« Harry Potter, tome 1 : À l'école des sorciers », « 1Q84. Livre 3, [Octobre-décembre] »).
const AFTER_NUMBER = String.raw`\s*[\])]?(?:\s*[,:.;\-–—]\s*.*)?$`;
// « True beauty. [Tome 15] », « Dune, tome 2 », « Naruto vol. 3 », « One Piece T.12 ».
// Un séparateur est exigé avant le mot : « Le Chat. 3 » n'est pas « Le Cha », tome 3.
// Après « tome » ou « vol. », le sous-titre peut suivre sans ponctuation : « Dune - Tome 2 Le Messie de Dune ».
const WITH_WORD = new RegExp(String.raw`^(.+?)[\s.,:;\-–—(\[]+(?:tome|t\.|vol\.?|volume|n°|#)\s*${NUMBER}(?:\s+\S.*$|${AFTER_NUMBER})`, "i");
// « Ça (Ça, Tome 2) », « Destination : Vide (Le Programme Conscience, Tome 1) » : la série est entre parenthèses.
const IN_PARENTHESES = new RegExp(String.raw`^.+?\(\s*([^()]+?)\s*[,;]\s*(?:tome|t\.|vol\.?|volume|n°|#|livre|book)\s*${NUMBER}\s*\)\s*$`, "i");
// « 1Q84. Livre 3 », « Les Misérables, partie 2 » : mots courants, donc ponctuation obligatoire avant.
const WITH_PART_WORD = new RegExp(String.raw`^(.+?)\s*[.,:;\-–—(\[]\s*(?:livre|partie|book|part|[ée]pisode)\s+${NUMBER}${AFTER_NUMBER}`, "i");
// « True Beauty. 16 », « One Piece, 12 », « Berserk : 4 » (séparateur obligatoire :
// « Fahrenheit 451 » n'est pas un tome 451)
// « Back to Paese. 2, Un nouvel hiver » : sous-titre après une virgule ou deux-points.
const WITH_SEPARATOR = /^(.+?)\s*[.,:]\s*(\d{1,3})(?:\s*[,:]\s+\S.*)?\s*$/;
// « Le Soldat Chamane - 6 - Le Renégat », « Le Trône de fer, L’Intégrale - 4 » : tirets espacés.
const WITH_DASH = /^(.+?)\s+[-–—]\s+(\d{1,3})(?:\s+[-–—:]\s+.+)?$/;

const ROMAN: Record<string, number> = { I: 1, V: 5, X: 10, L: 50 };

function parseVolumeNumber(text: string): number {
  if (/^\d+$/.test(text)) return Number(text);
  const letters = text.toUpperCase().split("").map((letter) => ROMAN[letter] ?? 0);
  return letters.reduce((total, value, index) => total + (value < (letters[index + 1] ?? 0) ? -value : value), 0);
}

/**
 * Série et tome lus dans le titre quand la fiche n'en donne pas :
 * « True beauty. [Tome 15] » → True beauty, 15. Renvoie null sinon.
 */
export function seriesFromTitle(title: string | undefined): { series: string; volume: string } | null {
  const text = title?.trim();
  if (!text) return null;
  const match =
    text.match(IN_PARENTHESES) ??
    text.match(WITH_WORD) ??
    text.match(WITH_PART_WORD) ??
    text.match(WITH_SEPARATOR) ??
    text.match(WITH_DASH);
  if (!match) return null;
  const series = cleanSeriesName(match[1]);
  const volume = parseVolumeNumber(match[2]);
  if (series.length < 2 || !(volume >= 1)) return null;
  return { series, volume: String(volume) };
}

/** « Hypérion. » ou « [Dune] » des notices de catalogue → « Hypérion », « Dune ». */
export function cleanSeriesName(name: string): string {
  return name
    .replace(/^[\s[(]+/, "")
    .replace(/[\s.,:;/\-–—([\])]+$/, "")
    .trim();
}

// Mots qui ne distinguent pas une série d'une autre : « Le cycle de Fondation »,
// « Dune chronicles » et « The Expanse » se rangent à Fondation, Dune et Expanse.
const GENERIC_SERIES_WORDS = new Set([
  "le", "la", "les", "l", "un", "une", "the", "a", "an", "de", "du", "des", "d", "of",
  "cycle", "saga", "serie", "series", "trilogie", "trilogy", "tetralogie", "chronique",
  "chroniques", "chronicles", "integrale",
]);

function significantWords(text: string): string[] {
  const words = normalize(text).replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter(Boolean);
  const kept = words.filter((word) => !GENERIC_SERIES_WORDS.has(word));
  return kept.length ? kept : words;
}

/** Clé de comparaison d'une série : sans accents, casse, articles ni « cycle », « saga »… */
export function seriesKey(name: string): string {
  return significantWords(name).join(" ");
}

/** Série et tome d'un livre : ceux de la fiche, sinon ceux lus dans le titre. */
export function seriesInfo(book: Pick<ShelfBook, "title" | "series" | "volume">): {
  series?: string;
  volume?: string;
  fromTitle: boolean;
} {
  // Une collection d'éditeur enregistrée comme série par une ancienne notice est ignorée.
  const stored = book.series && !isPublisherCollection(book.series) ? cleanSeriesName(book.series) : "";
  if (stored) return { series: stored, volume: book.volume, fromTitle: false };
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
    case "series": {
      // Nom de série commun à toutes les éditions d'une même série (voir groupSeries).
      const groupName = new Map<T, string>();
      for (const group of groupSeries(copy)) for (const book of group.books) groupName.set(book, group.series);
      return copy.sort((a, b) => {
        const infoA = seriesInfo(a);
        const infoB = seriesInfo(b);
        const seriesA = groupName.get(a) ?? infoA.series ?? sortableTitle(a.title);
        const seriesB = groupName.get(b) ?? infoB.series ?? sortableTitle(b.title);
        return collator.compare(seriesA, seriesB) || volumeNumber(infoA.volume) - volumeNumber(infoB.volume) || byTitle(a, b);
      });
    }
    case "year":
      return copy.sort((a, b) => Number(yearOf(b.publishedDate) ?? 0) - Number(yearOf(a.publishedDate) ?? 0) || byTitle(a, b));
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
  // ISBN recopié avec ses tirets ou ses espaces : « 978-2-264-05789-1 ».
  const compact = needle.replace(/[\s-]/g, "");
  if (/^\d{6,12}[\dx]?$/.test(compact) && book.isbn.replace(/-/g, "").toLowerCase().includes(compact)) return true;
  const series = seriesInfo(book).series ?? "";
  const haystack = normalize([book.title, ...(book.authors ?? []), book.isbn, book.series ?? "", series].join(" "));
  // « Le cycle d'Hypérion » trouve aussi les tomes rangés sous « Hypérion » :
  // les mots génériques (articles, « cycle »…) ne sont pas exigés.
  const words = needle.split(/\s+/);
  const significant = words.filter((word) => !GENERIC_SERIES_WORDS.has(word.replace(/[^a-z0-9]+/g, "")));
  return (significant.length ? significant : words).every((word) =>
    haystack.includes(word) || haystack.includes(word.replace(/^[a-z]['’]/, "")),
  );
}

function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    // « cœur » se cherche aussi « coeur », et l'apostrophe du clavier vaut la typographique.
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae")
    .replace(/’/g, "'")
    .trim();
}

/** « Coups de cœur », « coup de coeur »… : nom qui prête à confusion avec le cœur d'une fiche. */
export function isFavoritesName(name: string): boolean {
  return /^(mes )?coups? de coeurs?$/.test(normalize(name));
}

export interface SeriesGroup<T extends ShelfBook> {
  series: string;
  books: T[];
  /** Numéros de tomes possédés, triés. */
  volumes: number[];
  /**
   * Tomes manquants : entre le premier (1) et le plus haut possédé, puis
   * jusqu'au dernier tome de la série quand son nombre total est connu.
   */
  missing: number[];
  /** Nombre total de tomes (Wikidata), s'il est connu et cohérent. */
  total?: number;
}

/**
 * Regroupe les livres d'une même série (nom comparé sans accents ni casse) et
 * repère les trous : avec les tomes 1, 2, 4 et 6, il manque 3 et 5.
 */
export function groupSeries<T extends ShelfBook>(books: T[]): SeriesGroup<T>[] {
  type Draft = {
    words: string[];
    books: T[];
    fromCatalog: boolean;
    volumeOf: Map<T, string | undefined>;
    /** Noms rencontrés, avec le nombre de livres et leur origine. */
    names: Map<string, { count: number; fromCatalog: boolean }>;
    authors: Set<string>;
  };
  const byKey = new Map<string, Draft>();
  for (const book of books) {
    const info = seriesInfo(book);
    if (!info.series) continue;
    const words = significantWords(info.series);
    const key = words.join(" ");
    const group: Draft = byKey.get(key) ?? {
      words,
      books: [],
      fromCatalog: false,
      volumeOf: new Map(),
      names: new Map(),
      authors: new Set(),
    };
    group.books.push(book);
    group.volumeOf.set(book, info.volume);
    if (!info.fromTitle) group.fromCatalog = true;
    const name = group.names.get(info.series) ?? { count: 0, fromCatalog: false };
    group.names.set(info.series, { count: name.count + 1, fromCatalog: name.fromCatalog || !info.fromTitle });
    // Nom complet : « Brian Herbert » (Avant Dune) n'est pas « Frank Herbert » (Dune).
    for (const author of book.authors ?? []) {
      const name = normalize(author).replace(/[^a-z0-9]+/g, " ").trim();
      if (name) group.authors.add(name);
    }
    byKey.set(key, group);
  }

  // Une même série nommée différemment selon les éditions (« Hypérion » et
  // « Les Cantos d'Hypérion ») : la plus courte absorbe l'autre si elle y est
  // contenue mot pour mot et que les deux partagent un auteur.
  const drafts = [...byKey.values()].sort((a, b) => a.words.length - b.words.length);
  const merged: Draft[] = [];
  for (const draft of drafts) {
    const host = merged.find(
      (candidate) =>
        candidate.words.length < draft.words.length &&
        candidate.words.join("").length >= 4 &&
        containsWords(draft.words, candidate.words) &&
        [...candidate.authors].some((author) => draft.authors.has(author)),
    );
    if (!host) {
      merged.push(draft);
      continue;
    }
    host.books.push(...draft.books);
    draft.volumeOf.forEach((volume, book) => host.volumeOf.set(book, volume));
    draft.names.forEach((value, name) => {
      const current = host.names.get(name) ?? { count: 0, fromCatalog: false };
      host.names.set(name, { count: current.count + value.count, fromCatalog: current.fromCatalog || value.fromCatalog });
    });
    draft.authors.forEach((author) => host.authors.add(author));
    host.fromCatalog = host.fromCatalog || draft.fromCatalog;
  }

  return merged
    // Une série lue seulement dans les titres doit compter au moins deux livres.
    .filter((group) => group.fromCatalog || group.books.length >= 2)
    .map(({ names, books: groupBooks, volumeOf }): SeriesGroup<T> => {
      const group = { series: displayName(names), books: groupBooks };
      const volumes = [...new Set(group.books.map((book) => Number(volumeOf.get(book)?.match(/\d+/)?.[0])).filter((n) => Number.isFinite(n) && n > 0))].sort((a, b) => a - b);
      const highest = volumes[volumes.length - 1] ?? 0;
      // Total connu (Wikidata) : la plus grande valeur des livres de la série. Un
      // total inférieur au dernier tome possédé est périmé (série en cours) : ignoré.
      const known = Math.max(0, ...groupBooks.map((book) => book.seriesTotal ?? 0));
      const total = known >= highest && known > 0 && known <= 300 ? known : undefined;
      const last = total ?? highest;
      const owned = new Set(volumes);
      const missing: number[] = [];
      // Au-delà de 300 tomes on ne liste plus les trous (série atypique ou numéro mal lu).
      if (last <= 300) for (let number = 1; number <= last; number += 1) if (!owned.has(number)) missing.push(number);
      // Ordre des tomes, quel que soit le nom de série porté par chaque édition.
      const ordered = [...group.books].sort(
        (a, b) =>
          volumeNumber(volumeOf.get(a)) - volumeNumber(volumeOf.get(b)) ||
          collator.compare(sortableTitle(a.title), sortableTitle(b.title)),
      );
      return { ...group, books: ordered, volumes, missing, total };
    })
    .sort((a, b) => b.books.length - a.books.length || collator.compare(a.series, b.series));
}

export interface ShownSeries<T extends ShelfBook> extends SeriesGroup<T> {
  /** Tomes possédés dans toute la collection, affichés ou non. */
  ownedVolumes: number[];
  /** Livres de la série écartés par les filtres en cours. */
  hidden: number;
}

/**
 * Séries à afficher quand des filtres sont actifs. Les tomes manquants se
 * calculent sur toute la collection : un tome possédé mais filtré (pas encore
 * lu, rangé ailleurs…) n'est pas un tome manquant.
 */
export function groupShownSeries<T extends ShelfBook>(collection: T[], shown: T[]): ShownSeries<T>[] {
  const visible = new Set(shown.map((book) => book.isbn));
  return groupSeries(collection)
    .map((group): ShownSeries<T> => {
      const books = group.books.filter((book) => visible.has(book.isbn));
      const numbers = new Set(books.map((book) => volumeNumber(seriesInfo(book).volume)));
      return {
        ...group,
        books,
        volumes: group.volumes.filter((volume) => numbers.has(volume)),
        ownedVolumes: group.volumes,
        hidden: group.books.length - books.length,
      };
    })
    .filter((group) => group.books.length > 0)
    .sort((a, b) => b.books.length - a.books.length || collator.compare(a.series, b.series));
}

function accentCount(text: string): number {
  return text.normalize("NFD").replace(/[^̀-ͯ]/g, "").length;
}

/** Vrai si `inner` apparaît d'un seul tenant dans `outer` (mots entiers). */
function containsWords(outer: string[], inner: string[]): boolean {
  for (let start = 0; start + inner.length <= outer.length; start += 1) {
    if (inner.every((word, index) => outer[start + index] === word)) return true;
  }
  return false;
}

/**
 * Nom affiché d'une série : celui du catalogue plutôt que celui d'un titre, le
 * plus court en mots utiles (« Hypérion » plutôt que « Les Cantos d'Hypérion »,
 * pour que la recherche retrouve tous les tomes), puis le plus fréquent.
 */
function displayName(names: Map<string, { count: number; fromCatalog: boolean }>): string {
  return [...names.entries()]
    .sort(([nameA, a], [nameB, b]) =>
      Number(b.fromCatalog) - Number(a.fromCatalog) ||
      significantWords(nameA).length - significantWords(nameB).length ||
      b.count - a.count ||
      // « Ça » plutôt que « Ca » : la forme accentuée est la plus fidèle.
      accentCount(nameB) - accentCount(nameA) ||
      nameA.length - nameB.length,
    )[0][0];
}
