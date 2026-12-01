import type { ReadingStatus } from "../components/BookMetadata";

export type SimpleStatus = "a_lire" | "en_cours" | "lu" | "abandonne";

/** « Non lu » et « À lire » se confondaient : ils sont lus comme « À lire ». */
export function simplifyStatus(status: ReadingStatus | undefined, isRead?: boolean): SimpleStatus {
  if (status === "lu" || (!status && isRead)) return "lu";
  if (status === "en_cours" || status === "abandonne") return status;
  return "a_lire";
}
