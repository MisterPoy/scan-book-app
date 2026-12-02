export type ShelfDetectionConfidence = "high" | "medium" | "low";
export type ShelfDetectionStatus = "readable" | "uncertain" | "unreadable";

/** Zone approximative d'un dos sur la photo, en pourcentage (0 à 100). */
export interface ShelfSpineBox {
  xStart: number;
  xEnd: number;
  yStart: number;
  yEnd: number;
  orientation: "vertical" | "horizontal";
}

export interface ShelfDetectedBook {
  id: string;
  photoId: string;
  photoIndex: number;
  position: number;
  visibleText: string;
  title: string | null;
  author: string | null;
  volume?: string | null;
  series?: string | null;
  collection?: string | null;
  publisher?: string | null;
  isbnVisible?: string | null;
  spineBox?: ShelfSpineBox | null;
  /** Vrai quand la fiche vient de la relecture en gros plan. */
  closeupChecked?: boolean;
  confidence: ShelfDetectionConfidence;
  status: ShelfDetectionStatus;
  note: string;
}

export interface ShelfAnalysisUsage {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  /** Jetons d'entrée déjà en cache chez OpenAI (facturés moins cher). */
  cachedTokens?: number;
  /** Jetons de réflexion du modèle, déjà comptés dans `outputTokens`. */
  reasoningTokens?: number;
  /** Durée de l'appel OpenAI, en millisecondes. */
  durationMs?: number;
  /** Présent seulement si les tarifs OpenAI sont renseignés côté serveur. */
  estimatedCostUsd?: number;
}

export interface ShelfAnalysisResponse {
  books: Omit<ShelfDetectedBook, "id" | "photoId" | "photoIndex">[];
  warnings: string[];
  model: string;
  usage?: ShelfAnalysisUsage;
}

export interface ShelfCatalogCandidate {
  isbn: string;
  title: string;
  authors: string[];
  publisher?: string;
  publishedDate?: string;
  description?: string;
  pageCount?: number;
  thumbnail?: string;
  categories?: string[];
  series?: string;
  volume?: string;
  collection?: string;
  source: string;
  score: number;
}

export type ShelfReviewStatus =
  | "ready"
  | "review"
  | "unresolved"
  | "duplicate";

export interface ShelfReviewBook {
  id: string;
  detection: ShelfDetectedBook;
  candidates: ShelfCatalogCandidate[];
  selectedIsbn: string | null;
  status: ShelfReviewStatus;
  selected: boolean;
  queryTitle: string;
  queryAuthor: string;
  duplicateReason?: string;
}

export interface ExistingShelfBook {
  isbn: string;
  title: string;
  authors?: string[];
}
