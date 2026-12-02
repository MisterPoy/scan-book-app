import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import type { User } from "firebase/auth";
import { Flashlight } from "phosphor-react";
import AdminScreen from "../features/admin/AdminScreen";
import LibraryChips from "../features/libraries/LibraryChips";
import { useBackButtonClose } from "../hooks/useBackButtonClose";
import BookCover from "./BookCover";
import Button, { Spinner } from "./ui/Button";
import { Kicker, Notice } from "./ui/Display";
import { TextField } from "./ui/Field";
import { AlertIcon, BackIcon, CameraIcon, CheckIcon, PhoneIcon, PlusIcon, ScanIcon, SearchIcon, TrashIcon } from "./ui/icons";
import type { UserLibrary } from "../types/library";
import type {
  ExistingShelfBook,
  ShelfAnalysisResponse,
  ShelfAnalysisUsage,
  ShelfCatalogCandidate,
  ShelfDetectedBook,
  ShelfReviewBook,
} from "../types/shelfImport";
import {
  cropSpineImage,
  makeShelfThumbnail,
  prepareShelfImage,
  releaseShelfImage,
  type PreparedShelfImage,
} from "../utils/shelfImage";
import {
  captureShelfShot,
  openShelfCamera,
  setTorch,
  shelfCaptureMode,
  supportsTorch,
} from "../utils/shelfCamera";
import { qualityWarning } from "../utils/shelfImageQuality";
import {
  analyzeShelfCloseups,
  analyzeShelfPhoto,
  ShelfImportApiError,
} from "../services/shelfImportApi";
import {
  buildShelfReviewBooks,
  deduplicateShelfDetections,
  getShelfDuplicateReason,
  searchShelfCatalogCandidates,
} from "../utils/shelfCatalog";
import { getCameraErrorMessage, stopMediaStream } from "../utils/camera";
import {
  addTokens,
  computeShelfOutcome,
  emptyTokens,
  photoTokens,
  tokensFromUsage,
  type ShelfPhotoOrigin,
  type ShelfScanLog,
  type ShelfScanPhotoLog,
  type ShelfScanReviewCounts,
} from "../utils/shelfScanLog";
import { saveShelfScanLog, saveShelfScanOutcome } from "../services/shelfScanLogs";
import ShelfScanLogPanel from "./ShelfScanLogPanel";

type ImportPhase = "capture" | "analyzing" | "review" | "submitting";

interface ShelfImportModalProps {
  isOpen: boolean;
  user: User;
  existingBooks: ExistingShelfBook[];
  userLibraries: UserLibrary[];
  onClose: () => void;
  onConfirm: (isbns: string[], libraries?: string[]) => Promise<void>;
  /** Crée une bibliothèque sur le moment (renvoie son identifiant). */
  onCreateLibrary?: (name: string) => Promise<string | undefined>;
}

const MAX_PHOTOS = 5;

function formatBytes(bytes: number): string {
  return bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} Mo`
    : `${Math.max(1, Math.round(bytes / 1024))} Ko`;
}

function selectedCandidate(row: ShelfReviewBook): ShelfCatalogCandidate | undefined {
  return row.candidates.find((candidate) => candidate.isbn === row.selectedIsbn);
}

const SHELF_TORCH_STORAGE_KEY = "kodeks_shelf_torch_enabled";

function readStoredTorch(): boolean {
  try {
    return localStorage.getItem(SHELF_TORCH_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

function storeTorch(enabled: boolean): void {
  try {
    localStorage.setItem(SHELF_TORCH_STORAGE_KEY, String(enabled));
  } catch {
    // Préférence non mémorisée : sans conséquence.
  }
}

interface SavedScanLog {
  id: string;
  photos: ShelfScanPhotoLog[];
}

type DetectedOnPhoto = ShelfAnalysisResponse["books"][number];

const MAX_CLOSEUPS_PER_PHOTO = 16;
// Marge sous la limite de corps de requête de la fonction Vercel.
const MAX_CLOSEUPS_TOTAL_LENGTH = 3_900_000;
const confidenceRank = { low: 1, medium: 2, high: 3 } as const;

interface CloseupPassResult {
  books: DetectedOnPhoto[];
  usage?: ShelfAnalysisUsage;
  rereadCount: number;
}

/**
 * Deuxième passe : recadre les dos « uncertain » de la photo, les redresse et
 * les renvoie ensemble en un seul appel. Une relecture ne remplace la première
 * que si elle est au moins aussi sûre.
 */
async function rereadUncertainSpines(
  photo: PreparedShelfImage,
  books: DetectedOnPhoto[],
  user: User,
): Promise<CloseupPassResult> {
  const targets = books
    .filter((book) => book.status === "uncertain" && book.spineBox)
    .slice(0, MAX_CLOSEUPS_PER_PHOTO);
  const closeups: Array<{ position: number; imageDataUrl: string }> = [];
  let totalLength = 0;
  for (const target of targets) {
    if (!target.spineBox) continue;
    // Découpe dans l'original en pleine résolution quand il est disponible.
    const imageDataUrl =
      (photo.sourceUrl
        ? await cropSpineImage(photo.sourceUrl, target.spineBox).catch(() => null)
        : null) ?? (await cropSpineImage(photo.dataUrl, target.spineBox).catch(() => null));
    if (!imageDataUrl || totalLength + imageDataUrl.length > MAX_CLOSEUPS_TOTAL_LENGTH) continue;
    totalLength += imageDataUrl.length;
    closeups.push({ position: target.position, imageDataUrl });
  }
  if (closeups.length === 0) return { books, rereadCount: 0 };

  const result = await analyzeShelfCloseups(closeups, user);
  const rereadPositions = new Set(closeups.map((closeup) => closeup.position));
  const merged = books.map((book) => {
    if (!rereadPositions.has(book.position)) return book;
    const reread = result.books.find((candidate) => candidate.position === book.position);
    const better =
      reread &&
      reread.status !== "unreadable" &&
      (reread.status === "readable" || confidenceRank[reread.confidence] >= confidenceRank[book.confidence]);
    return better
      ? { ...book, ...reread, position: book.position, spineBox: book.spineBox, closeupChecked: true }
      : { ...book, closeupChecked: true };
  });
  return { books: merged, usage: result.usage, rereadCount: closeups.length };
}

function addUsage(total: ShelfAnalysisUsage, usage: ShelfAnalysisUsage | undefined): void {
  if (!usage) return;
  total.inputTokens += usage.inputTokens;
  total.outputTokens += usage.outputTokens;
  total.totalTokens += usage.totalTokens;
  if (usage.estimatedCostUsd !== undefined) {
    total.estimatedCostUsd = (total.estimatedCostUsd || 0) + usage.estimatedCostUsd;
  }
}

function formatUsd(value: number): string {
  return value.toLocaleString("fr-FR", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: value < 0.1 ? 3 : 2,
    maximumFractionDigits: value < 0.1 ? 3 : 2,
  });
}

const statusPresentation = {
  ready: { label: "Prêt", className: "border-ink bg-ink text-paper" },
  review: { label: "À vérifier", className: "border-ink text-ink" },
  unresolved: { label: "Non trouvé", className: "border-rule text-ink-2" },
  duplicate: { label: "Déjà présent", className: "border-rule text-ink-3" },
} as const;

export default function ShelfImportModal({
  isOpen,
  user,
  existingBooks,
  userLibraries,
  onClose,
  onConfirm,
  onCreateLibrary,
}: ShelfImportModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const nativeCameraInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const shotNoticeTimerRef = useRef<number | undefined>(undefined);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchEnabled, setTorchEnabled] = useState(readStoredTorch);
  const [pendingShot, setPendingShot] = useState<PreparedShelfImage | null>(null);
  const [shotNotice, setShotNotice] = useState<string | null>(null);
  const [previewSize, setPreviewSize] = useState<string | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const [phase, setPhase] = useState<ImportPhase>("capture");
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraCapturing, setCameraCapturing] = useState(false);
  const [photos, setPhotos] = useState<PreparedShelfImage[]>([]);
  const [reviewBooks, setReviewBooks] = useState<ShelfReviewBook[]>([]);
  const [selectedLibraries, setSelectedLibraries] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [progressLabel, setProgressLabel] = useState("");
  const [progressValue, setProgressValue] = useState(0);
  const [usage, setUsage] = useState<ShelfAnalysisUsage>({
    inputTokens: 0,
    outputTokens: 0,
    totalTokens: 0,
  });
  const [analyzedPhotoCount, setAnalyzedPhotoCount] = useState(0);
  const [searchingRows, setSearchingRows] = useState<Set<string>>(new Set());
  const [logStatus, setLogStatus] = useState<"saved" | "failed" | null>(null);
  const [showScanLog, setShowScanLog] = useState(false);
  const scanLogRef = useRef<Promise<SavedScanLog | null>>(Promise.resolve(null));
  const initialIsbnsRef = useRef<Map<string, string | null>>(new Map());
  const touchedRowsRef = useRef<Set<string>>(new Set());

  const photosRef = useRef<PreparedShelfImage[]>([]);
  photosRef.current = photos;
  const pendingShotRef = useRef<PreparedShelfImage | null>(null);
  pendingShotRef.current = pendingShot;

  const closeCamera = useCallback(() => {
    setCameraOpen(false);
    setCameraStarting(false);
    setCameraReady(false);
    setCameraCapturing(false);
    setTorchSupported(false);
    setPreviewSize(null);
    setPendingShot((shot) => {
      if (shot) releaseShelfImage(shot);
      return null;
    });
    if (videoRef.current) videoRef.current.srcObject = null;
    stopMediaStream(cameraStreamRef.current);
    cameraStreamRef.current = null;
  }, []);

  const requestClose = useCallback(() => {
    closeCamera();
    onClose();
  }, [closeCamera, onClose]);

  const selectedRows = useMemo(
    () =>
      reviewBooks.filter(
        (row) => row.selected && row.selectedIsbn && row.status !== "duplicate",
      ),
    [reviewBooks],
  );

  const statusCounts = useMemo(
    () =>
      reviewBooks.reduce(
        (counts, row) => ({ ...counts, [row.status]: counts[row.status] + 1 }),
        { ready: 0, review: 0, unresolved: 0, duplicate: 0 },
      ),
    [reviewBooks],
  );

  // Retour du téléphone dans la caméra plein écran : revenir à l'écran, sans le fermer.
  useBackButtonClose(isOpen && cameraOpen && phase === "capture", closeCamera);

  const handleScreenClose = useCallback(() => {
    if (showScanLog) {
      setShowScanLog(false);
      return;
    }
    if (cameraOpen) {
      closeCamera();
      return;
    }
    if (phase !== "analyzing" && phase !== "submitting") requestClose();
  }, [cameraOpen, closeCamera, phase, requestClose, showScanLog]);

  useEffect(() => {
    if (!cameraOpen || !isOpen || phase !== "capture") return;

    let cancelled = false;
    let openedStream: MediaStream | null = null;
    const previewVideo = videoRef.current;

    const openCamera = async () => {
      setCameraStarting(true);
      setCameraReady(false);
      setError(null);

      try {
        openedStream = await openShelfCamera();
        if (cancelled) {
          stopMediaStream(openedStream);
          return;
        }

        const video = videoRef.current;
        if (!video) throw new Error("L'aperçu de la caméra n'a pas pu être initialisé.");
        cameraStreamRef.current = openedStream;
        video.srcObject = openedStream;
        await video.play();
        if (cancelled) return;

        const track = openedStream.getVideoTracks()[0];
        const settings = track?.getSettings();
        if (settings?.width && settings.height) setPreviewSize(`${settings.width} × ${settings.height}`);
        const hasTorch = supportsTorch(track);
        setTorchSupported(hasTorch);
        if (hasTorch && readStoredTorch()) {
          const restored = await setTorch(track, true);
          if (!cancelled) setTorchEnabled(restored);
        }
        if (!cancelled) setCameraReady(true);
      } catch (cameraError) {
        stopMediaStream(openedStream);
        if (cancelled) return;
        setError(
          cameraError instanceof Error && cameraError.message.startsWith("La caméra")
            ? cameraError.message
            : getCameraErrorMessage(cameraError),
        );
        setCameraOpen(false);
      } finally {
        if (!cancelled) setCameraStarting(false);
      }
    };

    void openCamera();
    return () => {
      cancelled = true;
      stopMediaStream(openedStream);
      if (cameraStreamRef.current === openedStream) cameraStreamRef.current = null;
      if (previewVideo?.srcObject === openedStream) previewVideo.srcObject = null;
    };
  }, [cameraOpen, isOpen, phase]);

  useEffect(
    () => () => {
      stopMediaStream(cameraStreamRef.current);
      window.clearTimeout(shotNoticeTimerRef.current);
      photosRef.current.forEach(releaseShelfImage);
      if (pendingShotRef.current) releaseShelfImage(pendingShotRef.current);
    },
    [],
  );

  useEffect(() => {
    if (isOpen) return;
    closeCamera();
    setPhase("capture");
    photosRef.current.forEach(releaseShelfImage);
    setPhotos([]);
    setReviewBooks([]);
    setSelectedLibraries([]);
    setError(null);
    setWarnings([]);
    setProgressLabel("");
    setProgressValue(0);
  }, [closeCamera, isOpen]);

  if (!isOpen) return null;

  const prepareFiles = async (files: File[], origin: ShelfPhotoOrigin) => {
    if (files.length === 0) return;
    const remainingSlots = MAX_PHOTOS - photos.length;
    if (remainingSlots <= 0) {
      setError(`Vous pouvez analyser jusqu'à ${MAX_PHOTOS} photos par session.`);
      return;
    }

    setError(null);
    const prepared: PreparedShelfImage[] = [];
    for (const file of files.slice(0, remainingSlots)) {
      try {
        prepared.push({ ...(await prepareShelfImage(file)), origin });
      } catch (preparationError) {
        setError(
          preparationError instanceof Error
            ? preparationError.message
            : "Une photo n'a pas pu être préparée.",
        );
      }
    }
    setPhotos((current) => [...current, ...prepared]);
  };

  const handleFiles = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []);
    const origin: ShelfPhotoOrigin =
      event.target === nativeCameraInputRef.current ? "appareil-telephone" : "fichier";
    event.target.value = "";
    await prepareFiles(files, origin);
  };

  const startCamera = () => {
    if (photos.length >= MAX_PHOTOS) {
      setError(`Vous pouvez analyser jusqu'à ${MAX_PHOTOS} photos par session.`);
      return;
    }
    setError(null);
    setCameraOpen(true);
  };

  const showShotNotice = (message: string) => {
    window.clearTimeout(shotNoticeTimerRef.current);
    setShotNotice(message);
    shotNoticeTimerRef.current = window.setTimeout(() => setShotNotice(null), 2200);
  };

  const addCapturedPhoto = (prepared: PreparedShelfImage) => {
    const count = photos.length + 1;
    setPhotos((current) =>
      current.length < MAX_PHOTOS ? [...current, prepared] : current,
    );
    navigator.vibrate?.(60);
    if (count >= MAX_PHOTOS) {
      closeCamera();
      return;
    }
    showShotNotice(`Photo ${count}/${MAX_PHOTOS} ajoutée`);
  };

  const takePhoto = async () => {
    const video = videoRef.current;
    if (!video || cameraCapturing || pendingShot) return;
    setCameraCapturing(true);
    setError(null);
    try {
      const track = cameraStreamRef.current?.getVideoTracks()[0];
      const { file, mode } = await captureShelfShot(video, track);
      // Certains téléphones éteignent la torche pendant la vraie photo.
      if (torchEnabled) void setTorch(cameraStreamRef.current?.getVideoTracks()[0], true);
      const prepared: PreparedShelfImage = {
        ...(await prepareShelfImage(file)),
        origin: mode === "photo" ? "kodeks-photo" : "kodeks-apercu",
      };
      if (qualityWarning(prepared.quality)) {
        setPendingShot(prepared);
        return;
      }
      addCapturedPhoto(prepared);
    } catch (captureError) {
      setError(
        captureError instanceof Error
          ? captureError.message
          : "La photo n'a pas pu être prise.",
      );
      closeCamera();
    } finally {
      setCameraCapturing(false);
    }
  };

  const retakePendingShot = () => {
    if (pendingShot) releaseShelfImage(pendingShot);
    setPendingShot(null);
  };

  const keepPendingShot = () => {
    if (!pendingShot) return;
    const shot = pendingShot;
    setPendingShot(null);
    addCapturedPhoto(shot);
  };

  const toggleTorch = async () => {
    const next = !torchEnabled;
    const applied = await setTorch(cameraStreamRef.current?.getVideoTracks()[0], next);
    if (!applied) {
      showShotNotice("Le flash n'a pas pu être changé sur ce téléphone.");
      return;
    }
    setTorchEnabled(next);
    storeTorch(next);
  };

  const removePhoto = (photoId: string) => {
    const removed = photos.find((photo) => photo.id === photoId);
    if (removed) releaseShelfImage(removed);
    setPhotos((current) => current.filter((photo) => photo.id !== photoId));
    setError(null);
  };

  const runAnalysis = async () => {
    if (photos.length === 0) return;
    closeCamera();
    setPhase("analyzing");
    setError(null);
    setWarnings([]);
    setProgressValue(0);
    setUsage({ inputTokens: 0, outputTokens: 0, totalTokens: 0 });
    setAnalyzedPhotoCount(0);
    setLogStatus(null);
    scanLogRef.current = Promise.resolve(null);

    const detections: ShelfDetectedBook[] = [];
    const collectedWarnings: string[] = [];
    const failedPhotos: string[] = [];
    const collectedUsage: ShelfAnalysisUsage = { inputTokens: 0, outputTokens: 0, totalTokens: 0 };
    let analyzedCount = 0;
    let rereadTotal = 0;

    // Journal des analyses : une fiche par photo, remplie au fil de l'analyse.
    const analysisStartedAt = Date.now();
    const analyzedPhotos = [...photos];
    const photoLogs: ShelfScanPhotoLog[] = analyzedPhotos.map((photo, index) => ({
      index,
      name: photo.name,
      origin: photo.origin,
      sourceWidth: photo.sourceWidth,
      sourceHeight: photo.sourceHeight,
      width: photo.width,
      height: photo.height,
      encodedBytes: photo.encodedBytes,
      sharpness: photo.quality?.sharpness,
      brightness: photo.quality?.brightness,
      firstPass: emptyTokens(),
      detected: 0,
      uncertain: 0,
      unreadable: 0,
    }));
    let logModel: string | undefined;
    let catalogDurationMs: number | undefined;
    let reviewCounts: ShelfScanReviewCounts | undefined;
    let stopError: string | undefined;

    try {
      for (let index = 0; index < photos.length; index += 1) {
        const photo = photos[index];
        setProgressLabel(`Analyse de la photo ${index + 1} sur ${photos.length}`);
        setProgressValue(Math.round((index / (photos.length + 1)) * 100));
        try {
          const result = await analyzeShelfPhoto(photo.dataUrl, user);
          addUsage(collectedUsage, result.usage);
          logModel = result.model || logModel;
          photoLogs[index].firstPass = tokensFromUsage(result.usage);
          analyzedCount += 1;
          let photoBooks = result.books;
          if (photoBooks.some((book) => book.status === "uncertain" && book.spineBox)) {
            setProgressLabel(`Relecture en gros plan des dos incertains (photo ${index + 1})`);
            try {
              const closeupPass = await rereadUncertainSpines(photo, photoBooks, user);
              photoBooks = closeupPass.books;
              rereadTotal += closeupPass.rereadCount;
              addUsage(collectedUsage, closeupPass.usage);
              if (closeupPass.rereadCount > 0) {
                photoLogs[index].closeupPass = {
                  ...tokensFromUsage(closeupPass.usage),
                  rereadCount: closeupPass.rereadCount,
                };
              }
            } catch {
              collectedWarnings.push("La relecture en gros plan n'a pas abouti pour une photo : la première lecture est conservée.");
            }
          }
          photoLogs[index].detected = photoBooks.length;
          photoLogs[index].uncertain = photoBooks.filter((book) => book.status === "uncertain").length;
          photoLogs[index].unreadable = photoBooks.filter((book) => book.status === "unreadable").length;
          photoBooks.forEach((book, bookIndex) => {
            detections.push({
              ...book,
              id: `${photo.id}-${book.position}-${bookIndex}`,
              photoId: photo.id,
              photoIndex: index,
            });
          });
          collectedWarnings.push(...result.warnings);
        } catch (analysisError) {
          photoLogs[index].error =
            analysisError instanceof ShelfImportApiError
              ? analysisError.code || `HTTP_${analysisError.status ?? "?"}`
              : "ERREUR_INCONNUE";
          if (analysisError instanceof ShelfImportApiError) {
            if (analysisError.code === "OPENAI_NOT_CONFIGURED") {
              throw new Error(
                "La fonction est prête, mais la clé OpenAI n'est pas encore configurée sur le serveur.",
              );
            }
            if (
              analysisError.status === 401 ||
              analysisError.status === 403 ||
              analysisError.status === 413 ||
              analysisError.status === 429 ||
              analysisError.code === "SERVER_NOT_CONFIGURED" ||
              analysisError.code === "OPENAI_ACCOUNT_ERROR"
            ) {
              throw analysisError;
            }
          }
          failedPhotos.push(photo.name);
        }
      }

      const uniqueDetections = deduplicateShelfDetections(detections);
      if (uniqueDetections.length === 0) {
        throw new Error(
          failedPhotos.length === photos.length
            ? "Aucune photo n'a pu être analysée. Réessayez avec une photo plus rapprochée."
            : "Aucun livre suffisamment lisible n'a été détecté.",
        );
      }

      setProgressLabel("Recherche des éditions dans les catalogues");
      setProgressValue(85);
      const catalogStartedAt = Date.now();
      const rows = await buildShelfReviewBooks(uniqueDetections, existingBooks);
      catalogDurationMs = Date.now() - catalogStartedAt;
      initialIsbnsRef.current = new Map(rows.map((row) => [row.id, row.selectedIsbn]));
      touchedRowsRef.current = new Set();
      reviewCounts = rows.reduce<ShelfScanReviewCounts>(
        (counts, row) => ({ ...counts, [row.status]: counts[row.status] + 1 }),
        { ready: 0, review: 0, unresolved: 0, duplicate: 0 },
      );
      if (failedPhotos.length > 0) {
        collectedWarnings.push(
          `${failedPhotos.length} photo${failedPhotos.length > 1 ? "s n'ont" : " n'a"} pas pu être analysée${failedPhotos.length > 1 ? "s" : ""}.`,
        );
      }
      setReviewBooks(rows);
      if (rereadTotal > 0) {
        collectedWarnings.push(
          `${rereadTotal} dos incertain${rereadTotal > 1 ? "s ont été relus" : " a été relu"} en gros plan.`,
        );
      }
      setWarnings([...new Set(collectedWarnings)]);
      setUsage(collectedUsage);
      setAnalyzedPhotoCount(analyzedCount);
      setProgressValue(100);
      setPhase("review");
    } catch (analysisError) {
      stopError =
        analysisError instanceof ShelfImportApiError
          ? analysisError.code || `HTTP_${analysisError.status ?? "?"}`
          : analysisError instanceof Error
            ? analysisError.message
            : "ERREUR_INCONNUE";
      setError(
        analysisError instanceof Error
          ? analysisError.message
          : "L'analyse de l'étagère n'a pas abouti.",
      );
      setPhase("capture");
      setProgressLabel("");
      setProgressValue(0);
    }

    scanLogRef.current = recordScanLog(analyzedPhotos, photoLogs, {
      model: logModel,
      catalogDurationMs,
      totalDurationMs: Date.now() - analysisStartedAt,
      review: reviewCounts,
      error: stopError,
    });
  };

  /** Enregistre la fiche du journal ; un échec ne gêne jamais l'import. */
  const recordScanLog = async (
    analyzedPhotos: PreparedShelfImage[],
    photoLogs: ShelfScanPhotoLog[],
    details: Pick<ShelfScanLog, "model" | "catalogDurationMs" | "totalDurationMs" | "review" | "error">,
  ): Promise<SavedScanLog | null> => {
    // Aucun appel OpenAI facturé et aucune erreur : rien à tracer.
    if (photoLogs.every((photo) => photo.firstPass.calls === 0 && !photo.error)) return null;
    try {
      for (const [index, photo] of analyzedPhotos.entries()) {
        photoLogs[index].thumbnail = (await makeShelfThumbnail(photo.dataUrl).catch(() => null)) ?? undefined;
      }
      const log: ShelfScanLog = {
        createdAtIso: new Date().toISOString(),
        photos: photoLogs,
        totals: photoLogs.reduce((total, photo) => addTokens(total, photoTokens(photo)), emptyTokens()),
        ...details,
      };
      const id = await saveShelfScanLog(log, user.uid);
      setLogStatus("saved");
      return { id, photos: photoLogs };
    } catch (logError) {
      console.warn("[shelf-scan] Trace de l'analyse non enregistrée", logError);
      setLogStatus("failed");
      return null;
    }
  };

  /** Complète la fiche du journal avec ce que l'administrateur a gardé ou corrigé. */
  const recordScanOutcome = async (added: number) => {
    // La fiche peut encore être en cours d'écriture : on l'attend.
    const scanLog = await scanLogRef.current;
    if (!scanLog) return;
    try {
      const { total, perPhoto } = computeShelfOutcome(reviewBooks, initialIsbnsRef.current, touchedRowsRef.current);
      const photos = scanLog.photos.map((photo) => ({ ...photo, outcome: perPhoto.get(photo.index) }));
      await saveShelfScanOutcome(scanLog.id, { ...total, added, atIso: new Date().toISOString() }, photos);
    } catch (logError) {
      console.warn("[shelf-scan] Bilan de l'analyse non enregistré", logError);
    }
  };

  const updateRow = (rowId: string, update: Partial<ShelfReviewBook>) => {
    setReviewBooks((rows) =>
      rows.map((row) => (row.id === rowId ? { ...row, ...update } : row)),
    );
  };

  const chooseCandidate = (row: ShelfReviewBook, isbn: string) => {
    const candidate = row.candidates.find((item) => item.isbn === isbn);
    if (!candidate) return;
    const duplicateReason = getShelfDuplicateReason(candidate, existingBooks);
    touchedRowsRef.current.add(row.id);
    updateRow(row.id, {
      selectedIsbn: isbn,
      duplicateReason,
      status: duplicateReason ? "duplicate" : "review",
      selected: !duplicateReason,
    });
  };

  const searchRow = async (row: ShelfReviewBook) => {
    const title = row.queryTitle.trim();
    if (!title) {
      setError("Saisissez au moins un titre pour relancer la recherche.");
      return;
    }
    setError(null);
    touchedRowsRef.current.add(row.id);
    setSearchingRows((current) => new Set(current).add(row.id));
    try {
      const candidates = await searchShelfCatalogCandidates(
        title,
        row.queryAuthor.trim() || null,
        row.detection.volume || null,
        row.detection.publisher || null,
        row.detection.series || null,
      );
      const candidate = candidates[0];
      const duplicateReason = candidate
        ? getShelfDuplicateReason(candidate, existingBooks)
        : undefined;
      updateRow(row.id, {
        candidates,
        selectedIsbn: candidate?.isbn || null,
        duplicateReason,
        status: !candidate ? "unresolved" : duplicateReason ? "duplicate" : "review",
        selected: Boolean(candidate && !duplicateReason),
      });
    } catch {
      setError("La recherche dans les catalogues n'a pas abouti.");
    } finally {
      setSearchingRows((current) => {
        const next = new Set(current);
        next.delete(row.id);
        return next;
      });
    }
  };

  const confirmImport = async () => {
    const isbns = [...new Set(selectedRows.flatMap((row) => row.selectedIsbn || []))];
    if (isbns.length === 0) return;
    setPhase("submitting");
    setError(null);
    try {
      await onConfirm(isbns, selectedLibraries.length > 0 ? selectedLibraries : undefined);
      void recordScanOutcome(isbns.length);
    } catch (submissionError) {
      setError(
        submissionError instanceof Error
          ? submissionError.message
          : "Les livres n'ont pas pu être ajoutés.",
      );
      setPhase("review");
    }
  };

  const busy = phase === "analyzing" || phase === "submitting";
  const inReview = phase === "review" || phase === "submitting";

  return (
    <AdminScreen title={showScanLog ? "Journal des analyses" : "Importer une étagère"} onClose={handleScreenClose}>
      {showScanLog ? (
        <ShelfScanLogPanel onBack={() => setShowScanLog(false)} />
      ) : (
      <>
      <div className="grid gap-6 pb-28">
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <p className="max-w-2xl font-text text-[15.5px] leading-relaxed text-ink-2">
            Photographiez une tablette : Kodeks lit les dos, retrouve les éditions, puis vous vérifiez avant tout ajout.
          </p>
          {!busy && (
            <Button variant="link" size="sm" onClick={() => setShowScanLog(true)}>
              Journal des analyses
            </Button>
          )}
        </div>

        {error && <Notice tone="error">{error}</Notice>}

        {!inReview && (
          <>
            <ol className="grid gap-3 sm:grid-cols-3">
              {[
                ["Une tablette à la fois", "De face, les dos remplissent la photo, sans couper le haut ni le bas."],
                ["Net et sans reflet", "Téléphone immobile, laissez la mise au point se faire. Flash seulement si la pièce est sombre."],
                ["Vous vérifiez", "Les éditions ambiguës restent à confirmer avant l'ajout."],
              ].map(([title, description], index) => (
                <li key={title} className="grid grid-cols-[auto_1fr] gap-x-3 rounded-[14px] border border-rule bg-surface p-4">
                  <span className="row-span-2 font-display text-[28px] leading-none text-accent-ink">{index + 1}</span>
                  <p className="font-ui text-[14.5px] font-semibold text-ink">{title}</p>
                  <p className="mt-1 font-text text-[14px] leading-snug text-ink-2">{description}</p>
                </li>
              ))}
            </ol>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              className="sr-only"
              onChange={handleFiles}
              disabled={busy}
            />
            {/* Appareil photo natif du téléphone : qualité maximale, HDR, zoom et flash du système. */}
            <input
              ref={nativeCameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="sr-only"
              onChange={handleFiles}
              disabled={busy}
            />

            {phase === "capture" && !cameraOpen && photos.length < MAX_PHOTOS && (
              <div className="grid gap-3 sm:grid-cols-3">
                {[
                  {
                    key: "camera",
                    title: "Appareil photo de Kodeks",
                    text: "Plein écran avec flash, plusieurs photos d'affilée.",
                    icon: <CameraIcon />,
                    onClick: startCamera,
                    primary: true,
                  },
                  {
                    key: "native",
                    title: "Appareil photo du téléphone",
                    text: "Qualité maximale, zoom et HDR. Une photo à la fois.",
                    icon: <PhoneIcon />,
                    onClick: () => nativeCameraInputRef.current?.click(),
                  },
                  {
                    key: "files",
                    title: "Importer des photos",
                    text: "Fichiers JPEG, PNG ou WebP déjà pris.",
                    icon: <PlusIcon />,
                    onClick: () => fileInputRef.current?.click(),
                  },
                ].map((source) => (
                  <button
                    key={source.key}
                    type="button"
                    onClick={source.onClick}
                    className={`k-ui flex min-h-24 items-center gap-4 rounded-[16px] border p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                      source.primary
                        ? "border-transparent bg-action text-on-action hover:bg-action-hover"
                        : "border-rule bg-surface text-ink hover:border-ink"
                    }`}
                  >
                    <span
                      className={`grid size-12 shrink-0 place-items-center rounded-full [&_svg]:size-6 ${
                        source.primary ? "bg-white/15" : "bg-ink/[0.06]"
                      }`}
                    >
                      {source.icon}
                    </span>
                    <span>
                      <span className="block font-ui text-[15.5px] font-semibold">{source.title}</span>
                      <span className={`mt-0.5 block font-text text-[13.5px] ${source.primary ? "opacity-80" : "text-ink-2"}`}>
                        {source.text}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            )}

            {photos.length > 0 && (
              <section aria-label="Photos prêtes" className="grid gap-3">
                <Kicker>
                  {photos.length}/{MAX_PHOTOS} photo{photos.length > 1 ? "s" : ""}
                </Kicker>
                <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {photos.map((photo, index) => (
                    <li key={photo.id} className="overflow-hidden rounded-[14px] border border-rule bg-surface">
                      <div className="relative aspect-[4/3] bg-ink/[0.06]">
                        <img src={photo.dataUrl} alt={`Étagère ${index + 1}`} className="size-full object-cover" />
                        <span className="absolute left-2 top-2 rounded-full bg-black/65 px-2.5 py-1 font-ui text-xs font-semibold text-white">
                          Photo {index + 1}
                        </span>
                        {!busy && !cameraOpen && (
                          <button
                            type="button"
                            onClick={() => removePhoto(photo.id)}
                            aria-label={`Retirer la photo ${index + 1}`}
                            title="Retirer la photo"
                            className="k-ui absolute right-2 top-2 grid size-10 place-items-center rounded-full bg-paper/95 text-ink shadow transition-colors hover:bg-ink hover:text-paper"
                          >
                            <TrashIcon size={18} />
                          </button>
                        )}
                      </div>
                      <div className="grid gap-0.5 p-3 font-ui text-xs text-ink-3">
                        <p className="truncate font-medium text-ink-2">{photo.name}</p>
                        <p>
                          {photo.sourceWidth && photo.sourceHeight ? `Original ${photo.sourceWidth} × ${photo.sourceHeight} · ` : ""}
                          Envoi {photo.width} × {photo.height} · {formatBytes(photo.encodedBytes)}
                        </p>
                        {qualityWarning(photo.quality) && (
                          <p className="mt-1.5 flex items-start gap-1.5 text-ink-2">
                            <AlertIcon size={14} className="mt-px shrink-0" />
                            <span>{qualityWarning(photo.quality)} Vous pouvez la retirer et la reprendre.</span>
                          </p>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {phase === "analyzing" && (
              <div className="grid gap-3 rounded-[14px] border border-rule bg-surface p-5" role="status" aria-live="polite">
                <div className="flex items-center gap-3">
                  <Spinner />
                  <div>
                    <p className="font-ui text-[15px] font-semibold text-ink">{progressLabel}</p>
                    <p className="font-text text-[14px] text-ink-2">Vous pourrez tout vérifier avant l'ajout.</p>
                  </div>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-ink/[0.08]">
                  <div className="h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${progressValue}%` }} />
                </div>
              </div>
            )}

            <p className="max-w-2xl font-ui text-xs leading-relaxed text-ink-3">
              Les photos sont compressées et débarrassées de leurs métadonnées dans votre navigateur, puis envoyées au service
              OpenAI uniquement lorsque vous lancez l'analyse. Elles ne sont pas enregistrées dans votre collection.
            </p>
          </>
        )}

        {inReview && (
          <>
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {(["ready", "review", "unresolved", "duplicate"] as const).map((status) => (
                <div key={status} className="rounded-[14px] border border-rule bg-surface p-3">
                  <dt>
                    <Kicker>{statusPresentation[status].label}</Kicker>
                  </dt>
                  <dd className="mt-1.5 font-text text-[1.75rem] font-medium leading-none tabular-nums text-ink">{statusCounts[status]}</dd>
                </div>
              ))}
            </dl>

            {warnings.length > 0 && (
              <Notice>
                <strong className="font-semibold text-ink">Points à contrôler</strong>
                <ul className="mt-1 list-disc space-y-0.5 pl-4">
                  {warnings.map((warning) => (
                    <li key={warning}>{warning}</li>
                  ))}
                </ul>
              </Notice>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-text text-[14.5px] text-ink-2">Cochez uniquement les correspondances que vous avez vérifiées.</p>
              <Button
                variant="link"
                size="sm"
                disabled={phase === "submitting"}
                onClick={() =>
                  setReviewBooks((rows) => rows.map((row) => ({ ...row, selected: row.status === "ready" ? true : row.selected })))
                }
              >
                Cocher tous les prêts
              </Button>
            </div>

            <ul className="grid gap-3">
              {reviewBooks.map((row) => {
                const candidate = selectedCandidate(row);
                const presentation = statusPresentation[row.status];
                const searching = searchingRows.has(row.id);
                const label = candidate?.title || row.detection.visibleText || "ce livre";
                const details = [
                  row.detection.series ? `Série : ${row.detection.series}` : "",
                  row.detection.volume ? `Tome : ${row.detection.volume}` : "",
                  row.detection.collection ? `Collection : ${row.detection.collection}` : "",
                  row.detection.publisher ? `Éditeur : ${row.detection.publisher}` : "",
                ].filter(Boolean);
                return (
                  <li
                    key={row.id}
                    className={`rounded-[14px] border p-4 transition-colors ${row.selected ? "border-ink bg-surface" : "border-rule bg-surface/60"}`}
                  >
                    <div className="grid grid-cols-[auto_64px_1fr] items-start gap-3">
                      <input
                        type="checkbox"
                        checked={row.selected}
                        disabled={!candidate || row.status === "duplicate" || phase === "submitting"}
                        onChange={(event) => updateRow(row.id, { selected: event.target.checked })}
                        aria-label={`Ajouter ${label}`}
                        className="mt-1 size-5 cursor-pointer accent-[var(--k-ink)] disabled:cursor-not-allowed"
                      />
                      <BookCover
                        title={candidate?.title || row.detection.visibleText || "Livre"}
                        authors={candidate?.authors}
                        isbn={candidate?.isbn}
                        customCoverUrl={candidate?.thumbnail}
                        className="w-16 rounded-[2px_4px_4px_2px] shadow-cover"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <Kicker>
                            Photo {row.detection.photoIndex + 1} · position {row.detection.position}
                          </Kicker>
                          <span
                            className={`inline-flex h-6 items-center gap-1 rounded-full border px-2.5 font-ui text-xs font-semibold ${presentation.className}`}
                          >
                            {row.status === "unresolved" && <AlertIcon size={13} />}
                            {row.status === "ready" && <CheckIcon size={13} />}
                            {presentation.label}
                          </span>
                        </div>
                        {candidate ? (
                          <>
                            <p className="mt-1.5 font-display text-[18px] leading-tight text-ink">{candidate.title}</p>
                            <p className="mt-0.5 font-text text-[14px] text-ink-2">{candidate.authors.join(", ") || "Auteur non renseigné"}</p>
                            <p className="mt-0.5 font-ui text-xs text-ink-3">
                              {candidate.source} · ISBN {candidate.isbn}
                              {candidate.publishedDate ? ` · ${candidate.publishedDate}` : ""}
                            </p>
                          </>
                        ) : (
                          <p className="mt-1.5 font-text text-[14.5px] text-ink-2">Aucune édition trouvée automatiquement.</p>
                        )}
                        <p className="mt-2 font-text text-[13.5px] italic text-ink-2">
                          Lu sur le dos : « {row.detection.visibleText || "texte illisible"} »
                          {row.detection.closeupChecked ? " · relu en gros plan" : ""}
                        </p>
                        {details.length > 0 && <p className="mt-0.5 font-ui text-xs text-ink-3">{details.join(" · ")}</p>}
                      </div>
                    </div>

                    {(row.candidates.length > 1 || row.duplicateReason || row.status === "unresolved" || row.status === "review") && (
                      <div className="mt-3 grid gap-3 border-t border-rule pt-3">
                        {row.candidates.length > 1 && (
                          <label className="grid gap-1.5 font-ui text-[13px] font-semibold text-ink">
                            Édition retenue
                            <select
                              value={row.selectedIsbn || ""}
                              onChange={(event) => chooseCandidate(row, event.target.value)}
                              disabled={phase === "submitting"}
                              className="k-ui min-h-11 w-full rounded-[10px] border border-rule bg-paper px-3 font-ui text-sm font-normal text-ink focus-visible:border-ink focus-visible:outline-none"
                            >
                              {row.candidates.map((item) => (
                                <option key={`${item.source}-${item.isbn}`} value={item.isbn}>
                                  {item.title} — {item.authors[0] || "auteur inconnu"} — {item.publishedDate || "date inconnue"} — {item.isbn}
                                </option>
                              ))}
                            </select>
                          </label>
                        )}
                        {row.duplicateReason && <p className="font-ui text-[13px] text-ink-2">{row.duplicateReason}</p>}
                        {(row.status === "unresolved" || row.status === "review") && (
                          <form
                            className="grid items-end gap-2 sm:grid-cols-[1fr_1fr_auto]"
                            onSubmit={(event) => {
                              event.preventDefault();
                              void searchRow(row);
                            }}
                          >
                            <TextField
                              label="Titre à rechercher"
                              value={row.queryTitle}
                              disabled={phase === "submitting"}
                              onChange={(event) => updateRow(row.id, { queryTitle: event.target.value })}
                            />
                            <TextField
                              label="Auteur"
                              value={row.queryAuthor}
                              disabled={phase === "submitting"}
                              onChange={(event) => updateRow(row.id, { queryAuthor: event.target.value })}
                            />
                            <Button
                              type="submit"
                              variant="secondary"
                              icon={<SearchIcon />}
                              loading={searching}
                              loadingLabel="Recherche…"
                              disabled={phase === "submitting"}
                            >
                              Rechercher
                            </Button>
                          </form>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>

            {(userLibraries.length > 0 || onCreateLibrary) && (
              <fieldset className="grid gap-2">
                <legend className="mb-2">
                  <Kicker>Ranger les livres cochés dans</Kicker>
                </legend>
                <LibraryChips
                  libraries={userLibraries}
                  selected={selectedLibraries}
                  onChange={setSelectedLibraries}
                  onCreate={onCreateLibrary}
                />
              </fieldset>
            )}

            {usage.totalTokens > 0 && (
              <p className="font-ui text-xs leading-relaxed text-ink-3">
                Analyse OpenAI : {usage.totalTokens.toLocaleString("fr-FR")} jetons ({usage.inputTokens.toLocaleString("fr-FR")} en
                entrée, {usage.outputTokens.toLocaleString("fr-FR")} en sortie)
                {analyzedPhotoCount > 0 &&
                  (usage.estimatedCostUsd !== undefined ? (
                    <>
                      , soit environ {formatUsd(usage.estimatedCostUsd / analyzedPhotoCount)} par photo ({formatUsd(usage.estimatedCostUsd)}{" "}
                      au total).
                    </>
                  ) : (
                    <>
                      , soit {Math.round(usage.totalTokens / analyzedPhotoCount).toLocaleString("fr-FR")} jetons par photo. Coût non
                      affiché : tarifs OpenAI non renseignés sur le serveur.
                    </>
                  ))}
              </p>
            )}
            {logStatus && (
              <p className="font-ui text-xs text-ink-3" role="status">
                {logStatus === "saved"
                  ? "Analyse enregistrée dans le journal des analyses."
                  : "Cette analyse n'a pas pu être enregistrée dans le journal."}
              </p>
            )}
          </>
        )}
      </div>

      {/* Barre d'actions fixée en bas de l'écran */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-rule bg-paper/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 md:px-6">
          <span className="font-ui text-[13.5px] text-ink-2">
            {inReview
              ? `${selectedRows.length} livre${selectedRows.length > 1 ? "s" : ""} coché${selectedRows.length > 1 ? "s" : ""}`
              : `${photos.length} photo${photos.length > 1 ? "s" : ""} prête${photos.length > 1 ? "s" : ""}`}
          </span>
          <span className="flex flex-wrap justify-end gap-2">
            {phase === "review" && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setPhase("capture");
                  setReviewBooks([]);
                  setWarnings([]);
                }}
              >
                Reprendre les photos
              </Button>
            )}
            {!inReview && (
              <Button
                size="sm"
                icon={<ScanIcon />}
                loading={phase === "analyzing"}
                loadingLabel="Analyse…"
                disabled={photos.length === 0}
                onClick={runAnalysis}
              >
                Analyser {photos.length > 0 ? `${photos.length} photo${photos.length > 1 ? "s" : ""}` : "les photos"}
              </Button>
            )}
            {inReview && (
              <Button
                size="sm"
                icon={<CheckIcon />}
                loading={phase === "submitting"}
                loadingLabel="Ajout…"
                disabled={selectedRows.length === 0}
                onClick={confirmImport}
              >
                {selectedRows.length > 0 ? `Ajouter ${selectedRows.length} livre${selectedRows.length > 1 ? "s" : ""}` : "Ajouter"}
              </Button>
            )}
          </span>
        </div>
      </div>
      </>
      )}

      {phase === "capture" && cameraOpen && (
        <section className="k-ui fixed inset-0 z-[120] flex flex-col bg-black text-white" aria-label="Appareil photo plein écran">
          <div className="flex items-center justify-between gap-3 px-3 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))]">
            <button
              type="button"
              onClick={closeCamera}
              className="k-ui flex min-h-11 items-center gap-2 rounded-full bg-white/10 px-4 font-ui text-sm font-semibold transition-colors hover:bg-white/20 active:bg-white/30"
            >
              <BackIcon size={18} />
              Revenir
            </button>
            <span className="rounded-full bg-white/10 px-3 py-1.5 font-ui text-sm font-semibold" aria-live="polite">
              {photos.length}/{MAX_PHOTOS} photo{photos.length > 1 ? "s" : ""}
            </span>
            {torchSupported ? (
              <button
                type="button"
                onClick={toggleTorch}
                aria-pressed={torchEnabled}
                aria-label={torchEnabled ? "Éteindre le flash" : "Allumer le flash"}
                title={torchEnabled ? "Éteindre le flash" : "Allumer le flash"}
                className={`k-ui grid size-11 place-items-center rounded-full transition-colors ${
                  torchEnabled ? "bg-white text-[#121110]" : "bg-white/10 hover:bg-white/20 active:bg-white/30"
                }`}
              >
                <Flashlight size={22} weight={torchEnabled ? "fill" : "regular"} />
              </button>
            ) : (
              <span className="size-11" aria-hidden="true" />
            )}
          </div>

          <div className="relative min-h-0 flex-1 overflow-hidden">
            <video ref={videoRef} className="size-full object-cover" autoPlay muted playsInline aria-label="Aperçu de la caméra" />
            <div className="pointer-events-none absolute inset-x-[4%] inset-y-[8%] rounded-2xl border-2 border-white/85 shadow-[0_0_0_999px_rgb(0_0_0/0.28)]" />
            <div className="pointer-events-none absolute inset-x-0 top-3 flex justify-center px-4 text-center">
              <span className="rounded-full bg-black/65 px-3 py-1.5 font-ui text-xs font-medium">
                Une rangée · téléphone immobile · sans reflet
              </span>
            </div>
            {cameraReady && (
              <p className="pointer-events-none absolute inset-x-0 bottom-3 text-center font-ui text-[11px] text-white/75">
                {shelfCaptureMode() === "photo"
                  ? "Photo en pleine résolution du capteur"
                  : `Image de l'aperçu${previewSize ? ` (${previewSize})` : ""}`}
              </p>
            )}
            {shotNotice && (
              <div
                className="k-ui absolute left-1/2 top-14 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full bg-white px-4 py-2 font-ui text-sm font-semibold text-[#121110] shadow-lg"
                role="status"
              >
                <CheckIcon size={18} />
                {shotNotice}
              </div>
            )}
            {cameraStarting && (
              <div className="absolute inset-0 flex items-center justify-center gap-3 bg-black/70 font-ui text-sm" role="status">
                <Spinner />
                Ouverture de la caméra…
              </div>
            )}
            {pendingShot && (
              <div className="absolute inset-0 flex flex-col bg-black/90 p-4" role="alertdialog" aria-labelledby="shelf-pending-title">
                <img src={pendingShot.dataUrl} alt="Photo qui vient d'être prise" className="min-h-0 flex-1 rounded-xl object-contain" />
                <div className="mt-4 rounded-[14px] bg-[#fbfaf6] p-4 text-[#121110]">
                  <p id="shelf-pending-title" className="flex items-start gap-2 font-ui text-[14.5px] font-semibold">
                    <AlertIcon size={20} className="mt-px shrink-0" />
                    {qualityWarning(pendingShot.quality)}
                  </p>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={retakePendingShot}
                      className="k-ui min-h-11 rounded-[10px] bg-[#121110] px-3 font-ui text-sm font-semibold text-white transition-colors hover:bg-[#2b2926]"
                    >
                      Reprendre
                    </button>
                    <button
                      type="button"
                      onClick={keepPendingShot}
                      className="k-ui min-h-11 rounded-[10px] border border-[#121110] px-3 font-ui text-sm font-semibold transition-colors hover:bg-[#121110]/10"
                    >
                      Garder quand même
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-3 items-center px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4">
            <div>
              {photos.length > 0 && (
                <img
                  src={photos[photos.length - 1].dataUrl}
                  alt={`Dernière photo prise (${photos.length})`}
                  className="size-14 rounded-lg border-2 border-white/70 object-cover"
                />
              )}
            </div>
            <div className="flex justify-center">
              <button
                type="button"
                onClick={takePhoto}
                disabled={!cameraReady || cameraCapturing || Boolean(pendingShot)}
                aria-label="Prendre la photo"
                className="k-ui grid size-[76px] place-items-center rounded-full border-4 border-white bg-white/15 transition-[transform,background-color] hover:bg-white/25 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {cameraCapturing ? <Spinner /> : <span className="k-ui size-14 rounded-full bg-white" />}
              </button>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={closeCamera}
                className="k-ui min-h-11 rounded-full bg-white px-4 font-ui text-sm font-bold text-[#121110] transition-colors hover:bg-[#e9e6de]"
              >
                Terminer
              </button>
            </div>
          </div>
        </section>
      )}
    </AdminScreen>
  );
}
