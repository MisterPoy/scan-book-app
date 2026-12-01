import type {
  ExistingShelfBook,
  ShelfCatalogCandidate,
  ShelfDetectedBook,
  ShelfReviewBook,
} from "../types/shelfImport";
import { searchCatalog } from "../services/catalogApi";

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

export function scoreShelfCandidate(
  detectedTitle: string,
  detectedAuthor: string | null,
  candidate: Pick<ShelfCatalogCandidate, "title" | "authors" | "publisher">,
  detectedVolume: string | null = null,
  detectedPublisher: string | null = null,
): number {
  const normalizedDetectedTitle = normalizeShelfText(detectedTitle);
  const normalizedCandidateTitle = normalizeShelfText(candidate.title);
  let titleScore = tokenSimilarity(detectedTitle, candidate.title);
  if (
    normalizedDetectedTitle &&
    (normalizedDetectedTitle === normalizedCandidateTitle ||
      normalizedCandidateTitle.includes(normalizedDetectedTitle) ||
      normalizedDetectedTitle.includes(normalizedCandidateTitle))
  ) {
    titleScore = Math.max(titleScore, normalizedDetectedTitle === normalizedCandidateTitle ? 1 : 0.88);
  }

  const authorScore = detectedAuthor
    ? Math.max(...candidate.authors.map((author) => tokenSimilarity(detectedAuthor, author)), 0)
    : 0.65;

  const normalizedVolume = normalizeShelfText(detectedVolume);
  const volumeTokens: string[] = normalizedVolume.match(/\b(?:\d+|[ivxlcdm]+)\b/g) || [];
  const candidateTitle = normalizeShelfText(candidate.title);
  const candidateNumbers: string[] = candidateTitle.match(/\b(?:\d+|[ivxlcdm]+)\b/g) || [];
  const volumeScore = volumeTokens.length === 0
    ? 1
    : volumeTokens.some((token) => candidateNumbers.includes(token))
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

export async function searchShelfCatalogCandidates(
  title: string,
  author: string | null,
  volume: string | null = null,
  publisher: string | null = null,
): Promise<ShelfCatalogCandidate[]> {
  const result = await searchCatalog({
    mode: "shelf",
    title,
    author,
    volume,
    publisher,
    limit: 10,
  });
  return result.books
    .map((book): ShelfCatalogCandidate => ({
      isbn: book.isbn,
      title: book.title,
      authors: book.authors,
      publisher: book.publisher,
      publishedDate: book.publishedDate,
      description: book.description,
      pageCount: book.pageCount,
      thumbnail: book.thumbnail,
      categories: book.categories,
      source: book.sources.join(" + "),
      score: scoreShelfCandidate(title, author, book, volume, publisher),
    }))
    .filter((candidate) => candidate.score >= 0.35)
    .sort((left, right) => right.score - left.score)
    .slice(0, 5);
}

export function deduplicateShelfDetections(
  detections: ShelfDetectedBook[],
): ShelfDetectedBook[] {
  const confidenceWeight = { high: 3, medium: 2, low: 1 } as const;
  const uniqueDetections: ShelfDetectedBook[] = [];

  detections.forEach((detection) => {
    const title = normalizeShelfText(detection.title);
    const author = normalizeShelfText(detection.author);
    const overlappingIndex = title
      ? uniqueDetections.findIndex(
          (previous) =>
            previous.photoId !== detection.photoId &&
            normalizeShelfText(previous.title) === title &&
            normalizeShelfText(previous.author) === author,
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

export async function buildShelfReviewBooks(
  detections: ShelfDetectedBook[],
  existingBooks: ExistingShelfBook[],
): Promise<ShelfReviewBook[]> {
  return mapWithConcurrency(detections, 1, async (detection) => {
    await wait(250);
    if (!detection.title || detection.status === "unreadable") {
      return {
        id: detection.id,
        detection,
        candidates: [],
        selectedIsbn: null,
        status: "unresolved",
        selected: false,
        queryTitle: detection.title || "",
        queryAuthor: detection.author || "",
      };
    }

    const candidates = await searchShelfCatalogCandidates(
      detection.title,
      detection.author,
      detection.volume || null,
      detection.publisher || null,
    );
    const selectedCandidate = candidates[0];
    if (!selectedCandidate) {
      return {
        id: detection.id,
        detection,
        candidates: [],
        selectedIsbn: null,
        status: "unresolved",
        selected: false,
        queryTitle: detection.title,
        queryAuthor: detection.author || "",
      };
    }

    const duplicateReason = findExistingDuplicate(selectedCandidate, existingBooks);
    const scoreGap = selectedCandidate.score - (candidates[1]?.score || 0);
    const ready =
      detection.confidence === "high" &&
      detection.status === "readable" &&
      selectedCandidate.score >= 0.78 &&
      scoreGap >= 0.1;

    return {
      id: detection.id,
      detection,
      candidates,
      selectedIsbn: selectedCandidate.isbn,
      status: duplicateReason ? "duplicate" : ready ? "ready" : "review",
      selected: !duplicateReason && ready,
      queryTitle: detection.title,
      queryAuthor: detection.author || "",
      duplicateReason,
    };
  });
}

export function getShelfDuplicateReason(
  candidate: ShelfCatalogCandidate,
  existingBooks: ExistingShelfBook[],
): string | undefined {
  return findExistingDuplicate(candidate, existingBooks);
}
