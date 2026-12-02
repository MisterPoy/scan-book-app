import {
  addDoc,
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from "firebase/firestore";
import { db } from "../firebase";
import type { ShelfScanLog, ShelfScanPhotoLog } from "../utils/shelfScanLog";

/** Collection réservée à l'administrateur (voir `firestore.rules`). */
const SHELF_SCAN_LOGS = "shelfScanLogs";

/** Firestore refuse les valeurs `undefined` : on les retire avant l'écriture. */
function withoutUndefined<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export async function saveShelfScanLog(log: ShelfScanLog, uid: string): Promise<string> {
  const reference = await addDoc(collection(db, SHELF_SCAN_LOGS), {
    ...withoutUndefined(log),
    uid,
    createdAt: serverTimestamp(),
  });
  return reference.id;
}

export async function saveShelfScanOutcome(
  logId: string,
  outcome: NonNullable<ShelfScanLog["outcome"]>,
  photos: ShelfScanPhotoLog[],
): Promise<void> {
  await updateDoc(doc(db, SHELF_SCAN_LOGS, logId), withoutUndefined({ outcome, photos }));
}

export async function listShelfScanLogs(max = 200): Promise<ShelfScanLog[]> {
  const snapshot = await getDocs(
    query(collection(db, SHELF_SCAN_LOGS), orderBy("createdAt", "desc"), limit(max)),
  );
  return snapshot.docs.map((item) => {
    const data = item.data() as ShelfScanLog & { uid?: string; createdAt?: unknown };
    return {
      id: item.id,
      createdAtIso: data.createdAtIso,
      model: data.model,
      photos: data.photos || [],
      totals: data.totals,
      catalogDurationMs: data.catalogDurationMs,
      totalDurationMs: data.totalDurationMs || 0,
      review: data.review,
      error: data.error,
      outcome: data.outcome,
    };
  });
}
