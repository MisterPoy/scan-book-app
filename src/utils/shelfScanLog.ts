import type { ShelfAnalysisUsage } from "../types/shelfImport";

/**
 * Journal des analyses d'étagère (admin seulement) : une fiche par analyse,
 * pour mesurer le coût réel, la durée et la précision, et fixer un tarif.
 */

/** D'où vient la photo. */
export type ShelfPhotoOrigin = "kodeks-photo" | "kodeks-apercu" | "appareil-telephone" | "fichier";

export const shelfPhotoOriginLabels: Record<ShelfPhotoOrigin, string> = {
  "kodeks-photo": "Caméra Kodeks (pleine résolution)",
  "kodeks-apercu": "Caméra Kodeks (image de l'aperçu)",
  "appareil-telephone": "Appareil photo du téléphone",
  fichier: "Fichier importé",
};

export interface ShelfScanTokens {
  inputTokens: number;
  outputTokens: number;
  cachedTokens: number;
  reasoningTokens: number;
  durationMs: number;
  calls: number;
}

export interface ShelfScanPhotoLog {
  index: number;
  name: string;
  origin?: ShelfPhotoOrigin;
  sourceWidth?: number;
  sourceHeight?: number;
  width: number;
  height: number;
  encodedBytes: number;
  sharpness?: number;
  brightness?: number;
  /** Petite vignette JPEG pour reconnaître la photo. */
  thumbnail?: string;
  /** Code d'erreur si l'analyse de cette photo a échoué. */
  error?: string;
  firstPass: ShelfScanTokens;
  closeupPass?: ShelfScanTokens & { rereadCount: number };
  detected: number;
  uncertain: number;
  unreadable: number;
  /** Rempli quand les livres sont ajoutés. */
  outcome?: ShelfScanPhotoOutcome;
}

export interface ShelfScanPhotoOutcome {
  /** Livres ajoutés tels que Kodeks les proposait. */
  keptAsProposed: number;
  /** Livres ajoutés après changement d'édition ou nouvelle recherche. */
  corrected: number;
  /** Livres trouvés mais pas cochés. */
  rejected: number;
  /** Livres restés sans édition trouvée. */
  unresolved: number;
  /** Livres déjà dans la collection. */
  duplicates: number;
}

export interface ShelfScanReviewCounts {
  ready: number;
  review: number;
  unresolved: number;
  duplicate: number;
}

export interface ShelfScanLog {
  id?: string;
  createdAtIso: string;
  model?: string;
  photos: ShelfScanPhotoLog[];
  totals: ShelfScanTokens;
  /** Temps des recherches dans les catalogues, en millisecondes. */
  catalogDurationMs?: number;
  /** Temps total, du bouton « Analyser » à l'écran de vérification. */
  totalDurationMs: number;
  review?: ShelfScanReviewCounts;
  /** Erreur qui a arrêté l'analyse, s'il y en a une. */
  error?: string;
  outcome?: ShelfScanPhotoOutcome & { added: number; atIso: string };
}

export interface ShelfScanPrices {
  /** Dollars par million de jetons envoyés. */
  input: number;
  /** Dollars par million de jetons d'entrée servis depuis le cache. */
  cachedInput: number;
  /** Dollars par million de jetons reçus (réflexion comprise). */
  output: number;
}

/**
 * Tarif de gpt-6-luna relevé le 02/12/2026 sur des comparateurs de prix
 * (0,10 $ / 0,01 $ / 0,50 $ par million de jetons). À vérifier sur la page
 * officielle des tarifs OpenAI ; modifiable dans l'écran du journal.
 */
export const DEFAULT_SHELF_PRICES: ShelfScanPrices = { input: 0.1, cachedInput: 0.01, output: 0.5 };

export function emptyTokens(): ShelfScanTokens {
  return { inputTokens: 0, outputTokens: 0, cachedTokens: 0, reasoningTokens: 0, durationMs: 0, calls: 0 };
}

export function tokensFromUsage(usage: ShelfAnalysisUsage | undefined): ShelfScanTokens {
  const tokens = emptyTokens();
  if (!usage) return tokens;
  tokens.inputTokens = usage.inputTokens || 0;
  tokens.outputTokens = usage.outputTokens || 0;
  tokens.cachedTokens = usage.cachedTokens || 0;
  tokens.reasoningTokens = usage.reasoningTokens || 0;
  tokens.durationMs = usage.durationMs || 0;
  tokens.calls = 1;
  return tokens;
}

export function addTokens(total: ShelfScanTokens, part: ShelfScanTokens | undefined): ShelfScanTokens {
  if (!part) return total;
  return {
    inputTokens: total.inputTokens + part.inputTokens,
    outputTokens: total.outputTokens + part.outputTokens,
    cachedTokens: total.cachedTokens + part.cachedTokens,
    reasoningTokens: total.reasoningTokens + part.reasoningTokens,
    durationMs: total.durationMs + part.durationMs,
    calls: total.calls + part.calls,
  };
}

/** Jetons consommés par une photo, deuxième passe comprise. */
export function photoTokens(photo: ShelfScanPhotoLog): ShelfScanTokens {
  return addTokens(photo.firstPass, photo.closeupPass);
}

/** Coût en dollars : les jetons en cache sont comptés au tarif du cache. */
export function tokensCostUsd(tokens: ShelfScanTokens, prices: ShelfScanPrices): number {
  const cached = Math.min(tokens.cachedTokens, tokens.inputTokens);
  return (
    ((tokens.inputTokens - cached) * prices.input + cached * prices.cachedInput + tokens.outputTokens * prices.output) /
    1_000_000
  );
}

export interface ShelfScanSummary {
  analyses: number;
  photos: number;
  calls: number;
  costUsd: number;
  costPerPhotoUsd: number;
  tokensPerPhoto: number;
  secondsPerPhoto: number;
  detected: number;
  /** Livres validés tels quels sur l'ensemble des livres des analyses terminées par un ajout. */
  accuracy?: number;
}

export function summarizeShelfLogs(logs: ShelfScanLog[], prices: ShelfScanPrices): ShelfScanSummary {
  let photos = 0;
  let detected = 0;
  let totals = emptyTokens();
  let totalSeconds = 0;
  let judged = 0;
  let keptAsProposed = 0;

  for (const log of logs) {
    const analyzed = log.photos.filter((photo) => !photo.error);
    photos += analyzed.length;
    totals = addTokens(totals, log.totals);
    totalSeconds += log.totalDurationMs / 1000;
    detected += analyzed.reduce((sum, photo) => sum + photo.detected, 0);
    if (log.outcome) {
      const { keptAsProposed: kept, corrected, rejected, unresolved } = log.outcome;
      keptAsProposed += kept;
      judged += kept + corrected + rejected + unresolved;
    }
  }

  const costUsd = tokensCostUsd(totals, prices);
  return {
    analyses: logs.length,
    photos,
    calls: totals.calls,
    costUsd,
    costPerPhotoUsd: photos > 0 ? costUsd / photos : 0,
    tokensPerPhoto: photos > 0 ? Math.round((totals.inputTokens + totals.outputTokens) / photos) : 0,
    secondsPerPhoto: photos > 0 ? totalSeconds / photos : 0,
    detected,
    accuracy: judged > 0 ? keptAsProposed / judged : undefined,
  };
}

function csvCell(value: unknown): string {
  if (value === undefined || value === null) return "";
  const text = String(value);
  return /[";\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function decimal(value: number, digits: number): string {
  return value.toFixed(digits).replace(".", ",");
}

/** Export tableur (séparateur « ; », virgule décimale) : une ligne par photo. */
export function shelfLogsToCsv(logs: ShelfScanLog[], prices: ShelfScanPrices): string {
  const header = [
    "date", "modele", "photo", "origine", "original_l", "original_h", "envoi_l", "envoi_h", "poids_ko",
    "nettete", "luminosite", "erreur", "appels", "jetons_entree", "jetons_cache", "jetons_sortie",
    "jetons_reflexion", "duree_openai_s", "cout_usd", "dos_lus", "incertains", "illisibles", "relus_gros_plan",
    "gardes_tels_quels", "corriges", "rejetes", "non_trouves", "deja_presents",
  ];
  const lines = [header.join(";")];
  for (const log of logs) {
    for (const photo of log.photos) {
      const tokens = photoTokens(photo);
      lines.push(
        [
          log.createdAtIso,
          log.model,
          photo.index + 1,
          photo.origin ? shelfPhotoOriginLabels[photo.origin] : "",
          photo.sourceWidth,
          photo.sourceHeight,
          photo.width,
          photo.height,
          Math.round(photo.encodedBytes / 1024),
          photo.sharpness !== undefined ? decimal(photo.sharpness, 1) : "",
          photo.brightness !== undefined ? decimal(photo.brightness, 0) : "",
          photo.error,
          tokens.calls,
          tokens.inputTokens,
          tokens.cachedTokens,
          tokens.outputTokens,
          tokens.reasoningTokens,
          decimal(tokens.durationMs / 1000, 1),
          decimal(tokensCostUsd(tokens, prices), 5),
          photo.detected,
          photo.uncertain,
          photo.unreadable,
          photo.closeupPass?.rereadCount ?? 0,
          photo.outcome?.keptAsProposed,
          photo.outcome?.corrected,
          photo.outcome?.rejected,
          photo.outcome?.unresolved,
          photo.outcome?.duplicates,
        ]
          .map(csvCell)
          .join(";"),
      );
    }
  }
  // BOM : Excel lit alors correctement les accents.
  return String.fromCharCode(0xfeff) + lines.join("\r\n");
}

function emptyOutcome(): ShelfScanPhotoOutcome {
  return { keptAsProposed: 0, corrected: 0, rejected: 0, unresolved: 0, duplicates: 0 };
}

interface OutcomeRow {
  id: string;
  status: "ready" | "review" | "unresolved" | "duplicate";
  selected: boolean;
  selectedIsbn: string | null;
  detection: { photoIndex: number };
}

/**
 * Bilan de la vérification : ce que l'administrateur a gardé tel quel, corrigé
 * ou écarté, au total et par photo.
 */
export function computeShelfOutcome(
  rows: OutcomeRow[],
  initialIsbns: ReadonlyMap<string, string | null>,
  touchedRows: ReadonlySet<string>,
): { total: ShelfScanPhotoOutcome; perPhoto: Map<number, ShelfScanPhotoOutcome> } {
  const total = emptyOutcome();
  const perPhoto = new Map<number, ShelfScanPhotoOutcome>();
  for (const row of rows) {
    let key: keyof ShelfScanPhotoOutcome;
    if (row.status === "duplicate") key = "duplicates";
    else if (row.selected && row.selectedIsbn) {
      key = touchedRows.has(row.id) || initialIsbns.get(row.id) !== row.selectedIsbn ? "corrected" : "keptAsProposed";
    } else if (!row.selectedIsbn) key = "unresolved";
    else key = "rejected";
    total[key] += 1;
    const photo = perPhoto.get(row.detection.photoIndex) ?? emptyOutcome();
    photo[key] += 1;
    perPhoto.set(row.detection.photoIndex, photo);
  }
  return { total, perPhoto };
}
