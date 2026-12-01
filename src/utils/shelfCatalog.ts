import type {
  ExistingShelfBook,
  ShelfCatalogCandidate,
  ShelfDetectedBook,
  ShelfReviewBook,
} from "../types/shelfImport";
import { searchCatalog } from "../services/catalogApi";
import type { CatalogBook } from "../types/catalog";

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => globalThis.setTimeout(resolve, milliseconds));
}

export function normalizeShelfText(value: string | null | undefined): string {
  return (value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("fr")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function tokenSimilarity(left: string, right: string): number {
  const leftTokens = new Set(normalizeShelfText(left).split(" ").filter(Boolean));
  const rightTokens = new Set(normalizeShelfText(right).split(" ").filter(Boolean));
  if (leftTokens.size === 0 || rightTokens.size === 0) return 0;

  let intersection = 0;
  leftTokens.forEach((token) => {
    if (rightTokens.has(token)) intersection += 1;
  });
  return (2 * intersection) / (leftTokens.size + rightTokens.size);
}

function titleMatchScore(detected: string | null, candidate: string | undefined): number {
  const normalizedDetected = normalizeShelfText(detected);
  const normalizedCandidate = normalizeShelfText(candidate);
  if (!normalizedDetected || !normalizedCandidate) return 0;
  if (normalizedDetected === normalizedCandidate) return 1;
  const similarity = tokenSimilarity(normalizedDetected, normalizedCandidate);
  return normalizedCandidate.includes(normalizedDetected) || normalizedDetected.includes(normalizedCandidate)
    ? Math.max(similarity, 0.88)
    : similarity;
}

function volumeNumbers(value: string | null | undefined): string[] {
  return (normalizeShelfText(value).match(/\b(?:\d+|[ivxlcdm]+)\b/g) || [])
    .map((token) => (/^\d+$/.test(token) ? String(Number(token)) : token));
}

/**
 * Score de 0 à 1 entre un dos lu sur la photo et une fiche du catalogue :
 * titre 62 %, auteur 20 %, tome 14 %, éditeur 4 %. Le titre lu peut
 * correspondre au titre du livre ou au nom de sa série (manga, BD), et le
 * tome est comparé au numéro de série de la BnF quand il est connu.
 */
export function scoreShelfCandidate(
  detectedTitle: string,
  detectedAuthor: string | null,
  candidate: Pick<ShelfCatalogCandidate, "title" | "authors" | "publisher" | "series" | "volume">,
  detectedVolume: string | null = null,
  detectedPublisher: string | null = null,
  detectedSeries: string | null = null,
): number {
  const titleScore = Math.max(
    titleMatchScore(detectedTitle, candidate.title),
    // « One Piece » lu sur le dos, « Le fluide royal » dans la série One Piece.
    detectedVolume ? titleMatchScore(detectedTitle, candidate.series) : 0,
    titleMatchScore(detectedSeries, candidate.series),
  );

  const authorScore = detectedAuthor
    ? Math.max(...candidate.authors.map((author) => tokenSimilarity(detectedAuthor, author)), 0)
    : 0.65;

  const detectedNumbers = volumeNumbers(detectedVolume);
  const candidateNumbers = candidate.volume
    ? volumeNumbers(candidate.volume)
    : volumeNumbers(candidate.title);
  const volumeScore = detectedNumbers.length === 0
    ? 1
    : detectedNumbers.some((token) => candidateNumbers.includes(token))
      ? 1
      : candidateNumbers.length > 0
        ? 0
        : 0.4;
  const publisherScore = detectedPublisher
    ? tokenSimilarity(detectedPublisher, candidate.publisher || "")
    : 1;

  return Math.round(
    (titleScore * 0.62 + authorScore * 0.2 + volumeScore * 0.14 + publisherScore * 0.04) * 100,
  ) / 100;
}

function toCandidate(book: CatalogBook, score: number): ShelfCatalogCandidate {
  return {
    isbn: book.isbn,
    title: book.title,
    authors: book.authors,
    publisher: book.publisher,
    publishedDate: book.publishedDate,
    description: book.description,
    pageCount: book.pageCount,
    thumbnail: book.thumbnail,
    categories: book.categories,
    series: book.series,
    volume: book.volume,
    collection: book.collection,
    source: book.sources.join(" + "),
    score,
  };
}

/** ISBN lu en entier sur le dos (rare, mais décisif quand il l'est). */
export function readableIsbn(value: string | null | undefined): string | null {
  const digits = (value || "").replace(/[^0-9X]/gi, "").toUpperCase();
  return digits.length === 13 || digits.length === 10 ? digits : null;
}

export async function searchShelfCatalogCandidates(
  title: string,
  author: string | null,
  volume: string | null = null,
  publisher: string | null = null,
  series: string | null = null,
): Promise<ShelfCatalogCandidate[]> {
  const result = await searchCatalog({
    mode: "shelf",
    title,
    author,
    volume,
    series,
    publisher,
    limit: 10,
  });
  return result.books
    .map((book) => toCandidate(book, scoreShelfCandidate(title, author, book, volume, publisher, series)))
    .filter((candidate) => candidate.score >= 0.35)
    .sort((left, right) => right.score - left.score)
    .slice(0, 5);
}

async function searchShelfIsbn(isbn: string): Promise<ShelfCatalogCandidate[]> {
  try {
    const result = await searchCatalog({ mode: "isbn", isbn });
    return result.books.slice(0, 1).map((book) => toCandidate(book, 1));
  } catch {
    return [];
  }
}

/** Titre (ou série), tome et auteur : deux tomes d'une même série restent distincts. */
function detectionKey(detection: ShelfDetectedBook): string {
  const title = normalizeShelfText(detection.title || detection.series);
  if (!title) return "";
  return [title, volumeNumbers(detection.volume).join(" "), normalizeShelfText(detection.author)].join("|");
}

export function deduplicateShelfDetections(
  detections: ShelfDetectedBook[],
): ShelfDetectedBook[] {
  const confidenceWeight = { high: 3, medium: 2, low: 1 } as const;
  const uniqueDetections: ShelfDetectedBook[] = [];

  detections.forEach((detection) => {
    const key = detectionKey(detection);
    const overlappingIndex = key
      ? uniqueDetections.findIndex(
          (previous) => previous.photoId !== detection.photoId && detectionKey(previous) === key,
        )
      : -1;

    if (overlappingIndex === -1) {
      uniqueDetections.push(detection);
      return;
    }

    const previous = uniqueDetections[overlappingIndex];
    if (confidenceWeight[detection.confidence] > confidenceWeight[previous.confidence]) {
      uniqueDetections[overlappingIndex] = detection;
    }
  });

  return uniqueDetections.sort(
    (left, right) => left.photoIndex - right.photoIndex || left.position - right.position,
  );
}

function findExistingDuplicate(
  candidate: ShelfCatalogCandidate,
  existingBooks: ExistingShelfBook[],
): string | undefined {
  const byIsbn = existingBooks.find((book) => book.isbn === candidate.isbn);
  if (byIsbn) return "ISBN déjà présent dans votre collection";

  const candidateTitle = normalizeShelfText(candidate.title);
  const candidateAuthor = normalizeShelfText(candidate.authors[0]);
  const byWork = existingBooks.find(
    (book) =>
      normalizeShelfText(book.title) === candidateTitle &&
      (!candidateAuthor || normalizeShelfText(book.authors?.[0]) === candidateAuthor),
  );
  return byWork ? "Même titre et même auteur déjà présents" : undefined;
}

async function mapWithConcurrency<T, R>(
  values: T[],
  concurrency: number,
  mapper: (value: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(values.length);
  let nextIndex = 0;

  async function worker() {
    while (nextIndex < values.length) {
      const currentIndex = nextIndex;
      nextIndex += 1;
      results[currentIndex] = await mapper(values[currentIndex]);
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(concurrency, values.length) }, () => worker()),
  );
  return results;
}

/** Cherche au catalogue la fiche correspondant à un dos lu sur la photo. */
export async function buildShelfReviewBook(
  detection: ShelfDetectedBook,
  existingBooks: ExistingShelfBook[],
): Promise<ShelfReviewBook> {
  const queryTitle = detection.title || detection.series || "";
  const isbn = readableIsbn(detection.isbnVisible);
  const unresolved: ShelfReviewBook = {
    id: detection.id,
    detection,
    candidates: [],
    selectedIsbn: null,
    status: "unresolved",
    selected: false,
    queryTitle,
    queryAuthor: detection.author || "",
  };
  if ((!queryTitle && !isbn) || detection.status === "unreadable") return unresolved;

  const isbnCandidates = isbn ? await searchShelfIsbn(isbn) : [];
  const candidates = isbnCandidates.length || !queryTitle
    ? isbnCandidates
    : await searchShelfCatalogCandidates(
        queryTitle,
        detection.author,
        detection.volume || null,
        detection.publisher || null,
        detection.series || null,
      );
  const selectedCandidate = candidates[0];
  if (!selectedCandidate) return unresolved;

  const duplicateReason = findExistingDuplicate(selectedCandidate, existingBooks);
  const scoreGap = selectedCandidate.score - (candidates[1]?.score || 0);
  // Un ISBN lu en entier et retrouvé au catalogue suffit à identifier le livre.
  const ready = isbnCandidates.length > 0 || (
    detection.confidence === "high" &&
    detection.status === "readable" &&
    selectedCandidate.score >= 0.78 &&
    scoreGap >= 0.1
  );

  return {
    ...unresolved,
    candidates,
    selectedIsbn: selectedCandidate.isbn,
    status: duplicateReason ? "duplicate" : ready ? "ready" : "review",
    selected: !duplicateReason && ready,
    duplicateReason,
  };
}

export async function buildShelfReviewBooks(
  detections: ShelfDetectedBook[],
  existingBooks: ExistingShelfBook[],
): Promise<ShelfReviewBook[]> {
  return mapWithConcurrency(detections, 1, async (detection) => {
    await wait(250);
    return buildShelfReviewBook(detection, existingBooks);
  });
}

export function getShelfDuplicateReason(
  candidate: ShelfCatalogCandidate,
  existingBooks: ExistingShelfBook[],
): string | undefined {
  return findExistingDuplicate(candidate, existingBooks);
}
