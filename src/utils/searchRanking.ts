export interface SearchableBook {
  isbn?: string;
  title: string;
  authors?: string[];
  publishedDate?: string;
  language?: string;
  imageLinks?: { thumbnail?: string };
  description?: string;
  publisher?: string;
}

const normalize = (value: string | undefined): string =>
  (value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("fr")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const cleanIdentifier = (value: string | undefined): string =>
  (value ?? "").replace(/[^0-9X]/gi, "").toUpperCase();

/** Mots trop courants pour départager deux titres. */
const STOP_WORDS = new Set([
  "a", "au", "aux", "d", "de", "des", "du", "en", "et", "l", "la", "le", "les",
  "un", "une", "the", "of", "and",
]);

const meaningfulTokens = (value: string): string[] =>
  value.split(" ").filter((token) => token && !STOP_WORDS.has(token));

/**
 * Score de pertinence d'un résultat. Chaque mot de la recherche compte
 * (« Dune Herbert » : titre + auteur), puis l'édition française, la présence
 * d'une couverture et la richesse de la notice départagent les éditions.
 */
export const scoreSearchResult = (
  book: SearchableBook,
  query: string,
  preferredLanguage = "fr",
): number => {
  const normalizedQuery = normalize(query);
  const normalizedTitle = normalize(book.title);
  const normalizedAuthors = normalize(book.authors?.join(" "));
  const queryIdentifier = cleanIdentifier(query);
  const bookIdentifier = cleanIdentifier(book.isbn);
  let score = 0;

  if (queryIdentifier.length >= 10 && queryIdentifier === bookIdentifier) score += 120;
  if (normalizedTitle === normalizedQuery) score += 90;
  else if (normalizedTitle.startsWith(normalizedQuery)) score += 65;
  else if (normalizedTitle.includes(normalizedQuery)) score += 45;
  if (normalizedAuthors.includes(normalizedQuery)) score += 30;

  const isIdentifierQuery = queryIdentifier.length >= 10 && /^[0-9X\s-]+$/i.test(query.trim());
  const queryTokens = isIdentifierQuery ? [] : meaningfulTokens(normalizedQuery);
  if (queryTokens.length > 0) {
    const titleTokens = new Set(normalizedTitle.split(" "));
    const authorTokens = new Set(normalizedAuthors.split(" "));
    const inTitle = queryTokens.filter((token) => titleTokens.has(token)).length;
    const inAuthor = queryTokens.filter(
      (token) => !titleTokens.has(token) && authorTokens.has(token),
    ).length;
    const covered = inTitle + inAuthor;

    score += 40 * (covered / queryTokens.length);
    score += 20 * (inTitle / queryTokens.length);
    if (covered === 0) score -= 25;

    // Un titre chargé de mots absents de la recherche (« Dune ; suivi de… »,
    // coffrets, études) passe après le titre simple.
    const extraWords = meaningfulTokens(normalizedTitle).filter(
      (token) => !queryTokens.includes(token),
    ).length;
    score -= Math.min(10, extraWords);
  }

  const language = book.language?.toLowerCase();
  if (language?.startsWith(preferredLanguage)) score += 15;
  else if (language) score -= 5;
  if (book.imageLinks?.thumbnail) score += 15;
  if (book.description) score += 3;
  if (book.publisher) score += 2;

  return score;
};

const getDeduplicationKey = (book: SearchableBook): string => {
  const identifier = cleanIdentifier(book.isbn);
  if (identifier.length === 10 || identifier.length === 13) {
    return `isbn:${identifier}`;
  }

  return [
    "edition",
    normalize(book.title),
    normalize(book.authors?.[0]),
    book.publishedDate?.slice(0, 4) ?? "",
  ].join(":");
};

export const deduplicateAndRankBooks = <T extends SearchableBook>(
  books: T[],
  query: string,
  preferredLanguage = "fr",
): T[] => {
  const bestByEdition = new Map<string, T>();

  books.forEach((book) => {
    const key = getDeduplicationKey(book);
    const current = bestByEdition.get(key);
    if (
      !current ||
      scoreSearchResult(book, query, preferredLanguage) >
        scoreSearchResult(current, query, preferredLanguage)
    ) {
      bestByEdition.set(key, book);
    }
  });

  return [...bestByEdition.values()].sort(
    (left, right) =>
      scoreSearchResult(right, query, preferredLanguage) -
      scoreSearchResult(left, query, preferredLanguage),
  );
};
