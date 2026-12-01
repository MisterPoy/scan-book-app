import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import type { User } from "firebase/auth";
import {
  ArrowLeft,
  Books,
  Camera,
  CheckCircle,
  CircleNotch,
  DeviceMobileCamera,
  Flashlight,
  MagnifyingGlass,
  Plus,
  Trash,
  VideoCamera,
  Warning,
  X,
} from "phosphor-react";
import { useFocusTrap } from "../hooks/useFocusTrap";
import LibrarySelector from "./LibrarySelector";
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

type ImportPhase = "capture" | "analyzing" | "review" | "submitting";

interface ShelfImportModalProps {
  isOpen: boolean;
  user: User;
  existingBooks: ExistingShelfBook[];
  userLibraries: UserLibrary[];
  onClose: () => void;
  onConfirm: (isbns: string[], libraries?: string[]) => Promise<void>;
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
  ready: { label: "Prêt", className: "bg-green-100 text-green-800" },
  review: { label: "À vérifier", className: "bg-amber-100 text-amber-800" },
  unresolved: { label: "Non résolu", className: "bg-red-100 text-red-800" },
  duplicate: { label: "Déjà présent", className: "bg-gray-200 text-gray-700" },
} as const;

export default function ShelfImportModal({
  isOpen,
  user,
  existingBooks,
  userLibraries,
  onClose,
  onConfirm,
}: ShelfImportModalProps) {
  const modalRef = useFocusTrap<HTMLDivElement>(isOpen);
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

  useEffect(() => {
    const modal = modalRef.current;
    if (!modal) return;
    const handleCloseRequest = () => {
      // Échap dans la caméra plein écran : revenir à la fenêtre, sans la fermer.
      if (cameraOpen) {
        closeCamera();
        return;
      }
      if (phase !== "analyzing" && phase !== "submitting") requestClose();
    };
    modal.addEventListener("modal-close-request", handleCloseRequest);
    return () => modal.removeEventListener("modal-close-request", handleCloseRequest);
  }, [cameraOpen, closeCamera, modalRef, phase, requestClose]);

  useEffect(() => {
    if (!cameraOpen || !isOpen || phase !== "capture") return;

    let cancelled = false;
    let openedStream: MediaStream | null = null;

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
      if (videoRef.current?.srcObject === openedStream) videoRef.current.srcObject = null;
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

  const prepareFiles = async (files: File[]) => {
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
        prepared.push(await prepareShelfImage(file));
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
    event.target.value = "";
    await prepareFiles(files);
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
      const { file } = await captureShelfShot(video, track);
      // Certains téléphones éteignent la torche pendant la vraie photo.
      if (torchEnabled) void setTorch(cameraStreamRef.current?.getVideoTracks()[0], true);
      const prepared = await prepareShelfImage(file);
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

    const detections: ShelfDetectedBook[] = [];
    const collectedWarnings: string[] = [];
    const failedPhotos: string[] = [];
    const collectedUsage: ShelfAnalysisUsage = { inputTokens: 0, outputTokens: 0, totalTokens: 0 };
    let analyzedCount = 0;
    let rereadTotal = 0;

    try {
      for (let index = 0; index < photos.length; index += 1) {
        const photo = photos[index];
        setProgressLabel(`Analyse de la photo ${index + 1} sur ${photos.length}`);
        setProgressValue(Math.round((index / (photos.length + 1)) * 100));
        try {
          const result = await analyzeShelfPhoto(photo.dataUrl, user);
          addUsage(collectedUsage, result.usage);
          analyzedCount += 1;
          let photoBooks = result.books;
          if (photoBooks.some((book) => book.status === "uncertain" && book.spineBox)) {
            setProgressLabel(`Relecture en gros plan des dos incertains (photo ${index + 1})`);
            try {
              const closeupPass = await rereadUncertainSpines(photo, photoBooks, user);
              photoBooks = closeupPass.books;
              rereadTotal += closeupPass.rereadCount;
              addUsage(collectedUsage, closeupPass.usage);
            } catch {
              collectedWarnings.push("La relecture en gros plan n'a pas abouti pour une photo : la première lecture est conservée.");
            }
          }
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
      const rows = await buildShelfReviewBooks(uniqueDetections, existingBooks);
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
      setError(
        analysisError instanceof Error
          ? analysisError.message
          : "L'analyse de l'étagère n'a pas abouti.",
      );
      setPhase("capture");
      setProgressLabel("");
      setProgressValue(0);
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
    } catch (submissionError) {
      setError(
        submissionError instanceof Error
          ? submissionError.message
          : "Les livres n'ont pas pu être ajoutés.",
      );
      setPhase("review");
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-2 sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && phase !== "analyzing" && phase !== "submitting") {
          requestClose();
        }
      }}
    >
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="shelf-import-title"
        className="shelf-import-modal flex max-h-[96vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
      >
        <div className="shelf-import-header flex items-start justify-between gap-4 border-b px-4 py-4 sm:px-6">
          <div>
            <div className="mb-1 flex items-center gap-2 text-indigo-700">
              <Camera size={22} weight="bold" aria-hidden="true" />
              <span className="text-xs font-bold uppercase tracking-wide">Fonction administrateur</span>
            </div>
            <h2 id="shelf-import-title" className="text-xl font-bold text-gray-900 sm:text-2xl">
              Importer une étagère
            </h2>
            <p className="mt-1 text-sm text-gray-600">
              Les livres ne seront ajoutés qu'après votre vérification.
            </p>
          </div>
          <button
            type="button"
            onClick={requestClose}
            disabled={phase === "analyzing" || phase === "submitting"}
            className="rounded-full p-2 text-gray-600 transition hover:bg-white hover:text-gray-900 disabled:cursor-not-allowed disabled:opacity-40"
            aria-label="Fermer l'import d'étagère"
          >
            <X size={24} weight="bold" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-6">
          {error && (
            <div className="mb-5 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800" role="alert">
              <Warning size={20} weight="bold" className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {(phase === "capture" || phase === "analyzing") && (
            <>
              <div className="mb-5 grid gap-3 sm:grid-cols-3">
                {[
                  ["1", "Une tablette à la fois", "De face, les dos remplissent la photo, sans couper le haut ni le bas."],
                  ["2", "Net et sans reflet", "Téléphone immobile, laissez la mise au point se faire. Flash seulement si la pièce est sombre."],
                  ["3", "Vérification obligatoire", "Les éditions ambiguës resteront à confirmer."],
                ].map(([number, title, description]) => (
                  <div key={number} className="shelf-import-guide rounded-xl border p-4">
                    <div className="mb-2 flex h-7 w-7 items-center justify-center rounded-full bg-indigo-600 text-sm font-bold text-white">
                      {number}
                    </div>
                    <p className="font-semibold text-gray-900">{title}</p>
                    <p className="mt-1 text-sm text-gray-600">{description}</p>
                  </div>
                ))}
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                className="sr-only"
                onChange={handleFiles}
                disabled={phase === "analyzing"}
              />
              {/* Ouvre l'appareil photo natif du téléphone : qualité maximale, HDR, zoom et flash du système. */}
              <input
                ref={nativeCameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="sr-only"
                onChange={handleFiles}
                disabled={phase === "analyzing"}
              />

              {phase === "capture" && cameraOpen && (
                <section
                  className="fixed inset-0 z-[120] flex flex-col bg-black text-white"
                  aria-label="Appareil photo plein écran"
                >
                  <div className="flex items-center justify-between gap-3 px-3 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))]">
                    <button
                      type="button"
                      onClick={closeCamera}
                      className="flex items-center gap-2 rounded-full bg-white/10 px-3 py-2 text-sm font-semibold transition hover:bg-white/20 active:bg-white/30"
                    >
                      <ArrowLeft size={18} weight="bold" aria-hidden="true" />
                      Revenir
                    </button>
                    <span className="rounded-full bg-white/10 px-3 py-1.5 text-sm font-semibold" aria-live="polite">
                      {photos.length}/{MAX_PHOTOS} photo{photos.length > 1 ? "s" : ""}
                    </span>
                    {torchSupported ? (
                      <button
                        type="button"
                        onClick={toggleTorch}
                        aria-pressed={torchEnabled}
                        aria-label={torchEnabled ? "Éteindre le flash" : "Allumer le flash"}
                        title={torchEnabled ? "Éteindre le flash" : "Allumer le flash"}
                        className={`flex h-11 w-11 items-center justify-center rounded-full transition ${
                          torchEnabled
                            ? "bg-yellow-400 text-gray-900 hover:bg-yellow-300"
                            : "bg-white/10 hover:bg-white/20 active:bg-white/30"
                        }`}
                      >
                        <Flashlight size={22} weight={torchEnabled ? "fill" : "regular"} />
                      </button>
                    ) : (
                      <span className="h-11 w-11" aria-hidden="true" />
                    )}
                  </div>

                  <div className="relative min-h-0 flex-1 overflow-hidden">
                    <video
                      ref={videoRef}
                      className="h-full w-full object-cover"
                      autoPlay
                      muted
                      playsInline
                      aria-label="Aperçu de la caméra"
                    />
                    <div className="pointer-events-none absolute inset-x-[4%] inset-y-[8%] rounded-2xl border-2 border-white/85 shadow-[0_0_0_999px_rgb(0_0_0/0.28)]" />
                    <div className="pointer-events-none absolute inset-x-0 top-3 flex justify-center px-4 text-center">
                      <span className="rounded-full bg-black/65 px-3 py-1.5 text-xs font-medium">
                        Une rangée · téléphone immobile · sans reflet
                      </span>
                    </div>
                    {cameraReady && (
                      <p className="pointer-events-none absolute inset-x-0 bottom-3 text-center text-[11px] text-white/75">
                        {shelfCaptureMode() === "photo"
                          ? "Photo en pleine résolution du capteur"
                          : `Image de l'aperçu${previewSize ? ` (${previewSize})` : ""}`}
                      </p>
                    )}
                    {shotNotice && (
                      <div
                        className="absolute left-1/2 top-14 flex -translate-x-1/2 items-center gap-2 rounded-full bg-green-600/95 px-4 py-2 text-sm font-semibold shadow-lg"
                        role="status"
                      >
                        <CheckCircle size={18} weight="fill" aria-hidden="true" />
                        {shotNotice}
                      </div>
                    )}
                    {cameraStarting && (
                      <div className="absolute inset-0 flex items-center justify-center bg-black/70" role="status">
                        <CircleNotch size={30} weight="bold" className="mr-3 animate-spin" />
                        Ouverture de la caméra…
                      </div>
                    )}
                    {pendingShot && (
                      <div className="absolute inset-0 flex flex-col bg-black/90 p-4" role="alertdialog" aria-labelledby="shelf-pending-title">
                        <img
                          src={pendingShot.dataUrl}
                          alt="Photo qui vient d'être prise"
                          className="min-h-0 flex-1 rounded-xl object-contain"
                        />
                        <div className="mt-4 rounded-xl bg-amber-50 p-4 text-amber-900">
                          <p id="shelf-pending-title" className="flex items-start gap-2 font-semibold">
                            <Warning size={20} weight="bold" className="mt-0.5 shrink-0" aria-hidden="true" />
                            {qualityWarning(pendingShot.quality)}
                          </p>
                          <div className="mt-3 grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={retakePendingShot}
                              className="rounded-lg bg-indigo-600 px-3 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 active:bg-indigo-800"
                            >
                              Reprendre
                            </button>
                            <button
                              type="button"
                              onClick={keepPendingShot}
                              className="rounded-lg border border-amber-300 bg-white px-3 py-2.5 text-sm font-semibold text-amber-900 hover:bg-amber-100"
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
                          className="h-14 w-14 rounded-lg border-2 border-white/70 object-cover"
                        />
                      )}
                    </div>
                    <div className="flex justify-center">
                      <button
                        type="button"
                        onClick={takePhoto}
                        disabled={!cameraReady || cameraCapturing || Boolean(pendingShot)}
                        aria-label="Prendre la photo"
                        className="flex h-[76px] w-[76px] items-center justify-center rounded-full border-4 border-white bg-white/15 transition hover:bg-white/25 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {cameraCapturing ? (
                          <CircleNotch size={30} weight="bold" className="animate-spin" />
                        ) : (
                          <span className="h-14 w-14 rounded-full bg-white" />
                        )}
                      </button>
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={closeCamera}
                        className="rounded-full bg-white px-4 py-2.5 text-sm font-bold text-gray-900 transition hover:bg-gray-200 active:bg-gray-300"
                      >
                        Terminer
                      </button>
                    </div>
                  </div>
                </section>
              )}

              {phase === "capture" && !cameraOpen && photos.length < MAX_PHOTOS && (
                <div className="mb-5 grid gap-3 sm:grid-cols-3">
                  <button
                    type="button"
                    onClick={startCamera}
                    className="shelf-import-source shelf-import-source-primary flex min-h-28 items-center gap-4 rounded-2xl border p-4 text-left transition sm:min-h-40 sm:p-5"
                  >
                    <span className="shelf-import-source-icon flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl">
                      <VideoCamera size={30} weight="duotone" />
                    </span>
                    <span>
                      <span className="block text-lg font-bold">Utiliser l'appareil photo</span>
                      <span className="mt-1 block text-sm">Plein écran avec flash, sans quitter Kodeks.</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => nativeCameraInputRef.current?.click()}
                    className="shelf-import-source flex min-h-28 items-center gap-4 rounded-2xl border p-4 text-left transition sm:min-h-40 sm:p-5"
                  >
                    <span className="shelf-import-source-icon flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl">
                      <DeviceMobileCamera size={30} weight="duotone" />
                    </span>
                    <span>
                      <span className="block text-lg font-bold">Appareil photo du téléphone</span>
                      <span className="mt-1 block text-sm">Qualité maximale, zoom et HDR du téléphone. Une photo à la fois.</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="shelf-import-source flex min-h-28 items-center gap-4 rounded-2xl border p-4 text-left transition sm:min-h-40 sm:p-5"
                  >
                    <span className="shelf-import-source-icon flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl">
                      <Plus size={30} weight="bold" />
                    </span>
                    <span>
                      <span className="block text-lg font-bold">Importer des photos</span>
                      <span className="mt-1 block text-sm">Choisissez des fichiers JPEG, PNG ou WebP.</span>
                    </span>
                  </button>
                </div>
              )}

              {photos.length > 0 && (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {photos.map((photo, index) => (
                    <div key={photo.id} className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
                      <div className="relative aspect-[4/3] bg-gray-100">
                        <img src={photo.dataUrl} alt={`Étagère ${index + 1}`} className="h-full w-full object-cover" />
                        <span className="absolute left-2 top-2 rounded-full bg-black/70 px-2.5 py-1 text-xs font-semibold text-white">
                          Photo {index + 1}
                        </span>
                        {phase !== "analyzing" && !cameraOpen && (
                          <button
                            type="button"
                            onClick={() => removePhoto(photo.id)}
                            className="absolute right-2 top-2 rounded-full bg-white/95 p-2 text-red-600 shadow hover:bg-red-50"
                            aria-label={`Supprimer la photo ${index + 1}`}
                          >
                            <Trash size={18} weight="bold" />
                          </button>
                        )}
                      </div>
                      <div className="p-3 text-xs text-gray-600">
                        <p className="truncate font-medium text-gray-800">{photo.name}</p>
                        <p>
                          {photo.sourceWidth && photo.sourceHeight
                            ? `Original ${photo.sourceWidth} × ${photo.sourceHeight} · `
                            : ""}
                          Envoi {photo.width} × {photo.height} · {formatBytes(photo.encodedBytes)}
                        </p>
                        {qualityWarning(photo.quality) && (
                          <p className="mt-2 flex items-start gap-1.5 rounded-lg bg-amber-50 px-2 py-1.5 text-amber-800">
                            <Warning size={14} weight="bold" className="mt-0.5 shrink-0" aria-hidden="true" />
                            <span>{qualityWarning(photo.quality)} Vous pouvez la supprimer et la reprendre.</span>
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {phase === "analyzing" && (
                <div className="mt-6 rounded-xl border border-indigo-200 bg-indigo-50 p-5" role="status" aria-live="polite">
                  <div className="mb-3 flex items-center gap-3">
                    <CircleNotch size={24} weight="bold" className="animate-spin text-indigo-600" />
                    <div>
                      <p className="font-semibold text-indigo-950">{progressLabel}</p>
                      <p className="text-sm text-indigo-700">Vous pourrez tout vérifier avant l'ajout.</p>
                    </div>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-indigo-100">
                    <div className="h-full rounded-full bg-indigo-600 transition-all" style={{ width: `${progressValue}%` }} />
                  </div>
                </div>
              )}

              <p className="mt-5 text-xs leading-relaxed text-gray-500">
                Les photos sont compressées et débarrassées de leurs métadonnées dans votre navigateur,
                puis envoyées au service OpenAI uniquement lorsque vous lancez l'analyse. Elles ne sont pas
                enregistrées dans votre collection.
              </p>
            </>
          )}

          {(phase === "review" || phase === "submitting") && (
            <>
              <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {(
                  [
                    ["ready", statusCounts.ready],
                    ["review", statusCounts.review],
                    ["unresolved", statusCounts.unresolved],
                    ["duplicate", statusCounts.duplicate],
                  ] as const
                ).map(([status, count]) => (
                  <div key={status} className="rounded-xl border border-gray-200 p-3 text-center">
                    <div className="text-2xl font-bold text-gray-950">{count}</div>
                    <span className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${statusPresentation[status].className}`}>
                      {statusPresentation[status].label}
                    </span>
                  </div>
                ))}
              </div>

              {warnings.length > 0 && (
                <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                  <p className="mb-1 font-semibold">Points à contrôler</p>
                  <ul className="list-disc space-y-1 pl-5">
                    {warnings.map((warning) => <li key={warning}>{warning}</li>)}
                  </ul>
                </div>
              )}

              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-gray-600">
                  Cochez uniquement les correspondances que vous avez vérifiées.
                </p>
                <button
                  type="button"
                  onClick={() =>
                    setReviewBooks((rows) =>
                      rows.map((row) => ({
                        ...row,
                        selected: row.status === "ready" ? true : row.selected,
                      })),
                    )
                  }
                  className="text-sm font-semibold text-indigo-700 hover:text-indigo-900"
                >
                  Sélectionner tous les prêts
                </button>
              </div>

              <div className="space-y-4">
                {reviewBooks.map((row) => {
                  const candidate = selectedCandidate(row);
                  const presentation = statusPresentation[row.status];
                  const searching = searchingRows.has(row.id);
                  return (
                    <article key={row.id} className={`rounded-xl border-2 p-4 ${row.selected ? "border-indigo-300 bg-indigo-50/30" : "border-gray-200 bg-white"}`}>
                      <div className="flex items-start gap-3">
                        <input
                          type="checkbox"
                          checked={row.selected}
                          disabled={!candidate || row.status === "duplicate" || phase === "submitting"}
                          onChange={(event) => updateRow(row.id, { selected: event.target.checked })}
                          className="mt-2 h-5 w-5 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                          aria-label={`Sélectionner ${candidate?.title || row.detection.visibleText || "ce livre"}`}
                        />
                        <div className="h-28 w-20 shrink-0 overflow-hidden rounded-md bg-gray-100">
                          {candidate?.thumbnail ? (
                            <img src={candidate.thumbnail} alt="" className="h-full w-full object-cover" />
                          ) : (
                            <div className="flex h-full items-center justify-center text-gray-300"><Books size={34} /></div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="mb-2 flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <p className="text-xs font-medium uppercase tracking-wide text-gray-500">
                                Photo {row.detection.photoIndex + 1} · position {row.detection.position}
                              </p>
                              <p className="mt-0.5 text-sm text-gray-600">
                                Lu sur le dos : « {row.detection.visibleText || "texte illisible"} »
                              </p>
                              {(row.detection.series || row.detection.volume || row.detection.collection || row.detection.publisher) && (
                                <p className="mt-0.5 text-xs text-gray-500">
                                  {[
                                    row.detection.series ? `Série : ${row.detection.series}` : "",
                                    row.detection.volume ? `Tome : ${row.detection.volume}` : "",
                                    row.detection.collection ? `Collection : ${row.detection.collection}` : "",
                                    row.detection.publisher ? `Éditeur : ${row.detection.publisher}` : "",
                                  ].filter(Boolean).join(" · ")}
                                </p>
                              )}
                              {row.detection.closeupChecked && (
                                <p className="mt-0.5 text-xs font-medium text-indigo-700">Relu en gros plan</p>
                              )}
                            </div>
                            <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${presentation.className}`}>
                              {presentation.label}
                            </span>
                          </div>

                          {candidate ? (
                            <div className="mb-3">
                              <h3 className="font-semibold text-gray-950">{candidate.title}</h3>
                              <p className="text-sm text-gray-700">{candidate.authors.join(", ") || "Auteur non renseigné"}</p>
                              <p className="mt-1 text-xs text-gray-500">
                                {candidate.source} · ISBN {candidate.isbn}
                                {candidate.publishedDate ? ` · ${candidate.publishedDate}` : ""}
                              </p>
                            </div>
                          ) : (
                            <p className="mb-3 text-sm text-red-700">Aucune édition n'a été trouvée automatiquement.</p>
                          )}

                          {row.candidates.length > 1 && (
                            <label className="mb-3 block text-sm font-medium text-gray-700">
                              Édition retenue
                              <select
                                value={row.selectedIsbn || ""}
                                onChange={(event) => chooseCandidate(row, event.target.value)}
                                disabled={phase === "submitting"}
                                className="mt-1 block w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200"
                              >
                                {row.candidates.map((item) => (
                                  <option key={`${item.source}-${item.isbn}`} value={item.isbn}>
                                    {item.title} — {item.authors[0] || "auteur inconnu"} — {item.publishedDate || "date inconnue"} — {item.isbn}
                                  </option>
                                ))}
                              </select>
                            </label>
                          )}

                          {row.duplicateReason && (
                            <p className="mb-3 rounded-lg bg-gray-100 px-3 py-2 text-xs font-medium text-gray-700">
                              {row.duplicateReason}
                            </p>
                          )}

                          {(row.status === "unresolved" || row.status === "review") && (
                            <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                              <label className="text-xs font-medium text-gray-700">
                                Titre à rechercher
                                <input
                                  value={row.queryTitle}
                                  onChange={(event) => updateRow(row.id, { queryTitle: event.target.value })}
                                  disabled={phase === "submitting"}
                                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                                />
                              </label>
                              <label className="text-xs font-medium text-gray-700">
                                Auteur
                                <input
                                  value={row.queryAuthor}
                                  onChange={(event) => updateRow(row.id, { queryAuthor: event.target.value })}
                                  disabled={phase === "submitting"}
                                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                                />
                              </label>
                              <button
                                type="button"
                                onClick={() => searchRow(row)}
                                disabled={searching || phase === "submitting"}
                                className="mt-auto flex h-10 items-center justify-center gap-2 rounded-lg bg-gray-900 px-4 text-sm font-semibold text-white hover:bg-gray-800 disabled:opacity-50"
                              >
                                {searching ? <CircleNotch size={17} className="animate-spin" /> : <MagnifyingGlass size={17} />}
                                Rechercher
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>

              {userLibraries.length > 0 && (
                <div className="mt-6 border-t border-gray-200 pt-6">
                  <LibrarySelector
                    libraries={userLibraries}
                    selectedLibraries={selectedLibraries}
                    onSelectionChange={setSelectedLibraries}
                    title="Ajouter les livres sélectionnés à une bibliothèque (optionnel)"
                    emptyMessage="Créez d'abord une bibliothèque pour classer ces livres"
                  />
                </div>
              )}

              {usage.totalTokens > 0 && (
                <p className="mt-5 text-xs text-gray-500">
                  Analyse OpenAI : {usage.totalTokens.toLocaleString("fr-FR")} jetons
                  ({usage.inputTokens.toLocaleString("fr-FR")} en entrée, {usage.outputTokens.toLocaleString("fr-FR")} en sortie)
                  {analyzedPhotoCount > 0 && (
                    usage.estimatedCostUsd !== undefined
                      ? <>, soit environ {formatUsd(usage.estimatedCostUsd / analyzedPhotoCount)} par photo ({formatUsd(usage.estimatedCostUsd)} au total).</>
                      : <>, soit {Math.round(usage.totalTokens / analyzedPhotoCount).toLocaleString("fr-FR")} jetons par photo. Coût non affiché : tarifs OpenAI non renseignés sur le serveur.</>
                  )}
                </p>
              )}
            </>
          )}
        </div>

        <div className="shelf-import-guide flex flex-col-reverse gap-3 border-t px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="text-sm text-gray-600">
            {phase === "review" || phase === "submitting" ? (
              <><strong>{selectedRows.length}</strong> livre{selectedRows.length > 1 ? "s" : ""} sélectionné{selectedRows.length > 1 ? "s" : ""}</>
            ) : (
              <><strong>{photos.length}</strong> photo{photos.length > 1 ? "s" : ""} prête{photos.length > 1 ? "s" : ""}</>
            )}
          </div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <button
              type="button"
              onClick={requestClose}
              disabled={phase === "analyzing" || phase === "submitting"}
              className="rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-100 disabled:opacity-50"
            >
              Annuler
            </button>
            {phase === "capture" && (
              <button
                type="button"
                onClick={runAnalysis}
                disabled={photos.length === 0}
                className="flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-gray-300"
              >
                <Camera size={19} weight="bold" />
                Analyser {photos.length > 0 ? `${photos.length} photo${photos.length > 1 ? "s" : ""}` : "les photos"}
              </button>
            )}
            {phase === "review" && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setPhase("capture");
                    setReviewBooks([]);
                    setWarnings([]);
                  }}
                  className="rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-sm font-semibold text-indigo-700 hover:bg-indigo-100"
                >
                  Reprendre les photos
                </button>
                <button
                  type="button"
                  onClick={confirmImport}
                  disabled={selectedRows.length === 0}
                  className="flex items-center justify-center gap-2 rounded-lg bg-green-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-green-700 disabled:cursor-not-allowed disabled:bg-gray-300"
                >
                  <CheckCircle size={19} weight="bold" />
                  {selectedRows.length > 0
                    ? `Ajouter ${selectedRows.length} livre${selectedRows.length > 1 ? "s" : ""}`
                    : "Ajouter les livres sélectionnés"}
                </button>
              </>
            )}
            {phase === "submitting" && (
              <button type="button" disabled className="flex items-center justify-center gap-2 rounded-lg bg-green-600 px-5 py-2.5 text-sm font-semibold text-white opacity-75">
                <CircleNotch size={19} weight="bold" className="animate-spin" />
                Ajout en cours...
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
