import { useEffect, useState } from "react";
import { useZxing } from "react-zxing";
import { Flashlight } from "phosphor-react";
import BookCover from "./BookCover";
import Button, { IconButton } from "./ui/Button";
import { Kicker, Notice } from "./ui/Display";
import { TextField } from "./ui/Field";
import { CameraIcon, CheckIcon, CloseIcon } from "./ui/icons";
import { fetchBookMetadata } from "../utils/bookApi";
import { RATE_LIMITED_SHORT_MESSAGE, isCatalogRateLimited } from "../services/catalogApi";
import type { ScannedBook } from "../types/bulkAdd";
import { cleanISBN } from '../utils/searchHelpers';
import { getCameraErrorMessage } from '../utils/camera';

type ScanMode = 'single' | 'batch';

interface Props {
  mode: ScanMode;
  onDetected?: (code: string) => void; // Mode single
  onBulkScanComplete?: (isbns: string[]) => void; // Mode batch
  onClose: () => void;
  existingIsbns?: Set<string>; // Pour anti-doublon
}

function InfoIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-[18px]" aria-hidden="true">
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="1.75" />
      <path d="M12 11v6M12 7.5v.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

// Livre de la pile du scan par lot : couverture, titre, retrait.
function ScannedBookMiniCard({ book, onRemove }: { book: ScannedBook; onRemove: () => void }) {
  return (
    <li className="relative grid w-[88px] shrink-0 gap-1.5">
      <BookCover
        title={book.title || `ISBN ${book.isbn}`}
        authors={book.authors}
        isbn={book.isbn}
        customCoverUrl={book.thumbnail}
        className="w-[88px] rounded-[2px_5px_5px_2px] shadow-cover"
      />
      <span className="line-clamp-2 font-ui text-[11.5px] font-semibold leading-tight text-ink">
        {book.isLoading ? "Recherche…" : book.title || `ISBN ${book.isbn}`}
      </span>
      {book.error && <span className="font-ui text-[11px] text-ink-3">{book.error}</span>}
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Retirer ${book.title || book.isbn} de la pile`}
        title="Retirer de la pile"
        className="k-ui absolute -right-1.5 -top-1.5 grid size-8 place-items-center rounded-full border border-rule bg-surface text-ink shadow transition-colors hover:bg-ink hover:text-paper"
      >
        <CloseIcon size={14} />
      </button>
    </li>
  );
}

export default function ISBNScanner({ mode = 'single', onDetected, onBulkScanComplete, onClose, existingIsbns }: Props) {
  const [error, setError] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(true);
  const [helpVisible, setHelpVisible] = useState(false);
  const [cameraInfo, setCameraInfo] = useState<string>("");
  const [manualIsbn, setManualIsbn] = useState('');

  // États pour le mode batch
  const [scannedBooks, setScannedBooks] = useState<ScannedBook[]>([]);
  const [duplicateWarning, setDuplicateWarning] = useState(false);

  // État pour le feedback visuel universel
  const [scanFeedback, setScanFeedback] = useState<{
    type: 'success' | 'duplicate' | 'error' | null;
    message: string;
  }>({ type: null, message: '' });

  // États pour le flash/torch avec persistance localStorage
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchEnabled, setTorchEnabled] = useState(() => {
    // Récupérer la préférence sauvegardée
    const saved = localStorage.getItem('kodeks_torch_enabled');
    return saved === 'true';
  });

  const { ref } = useZxing({
    onDecodeResult(result) {
      setError(null);
      const code = result.getText();

      // Vérifier si déjà dans la bibliothèque
      if (existingIsbns && existingIsbns.has(code)) {
        showScanFeedback('duplicate', 'Déjà présent dans votre bibliothèque !');
        setDuplicateWarning(true);
        setTimeout(() => setDuplicateWarning(false), 2000);
        return; // Ne pas ajouter
      }

      if (mode === 'single') {
        // Mode single : afficher feedback et appeler onDetected
        showScanFeedback('success', 'Livre détecté !');
        onDetected?.(code);
      } else {
        // Mode batch : ajouter à la pile
        handleBatchScan(code);
      }
    },
    onDecodeError() {
      // Erreurs de scan normales (pas de code trouvé)
    },
    onError(err) {
      setError(getCameraErrorMessage(err));
    },
    paused: !cameraActive,
    constraints: {
      video: {
        width: { ideal: 1920, min: 1280 },
        height: { ideal: 1080, min: 720 },
        facingMode: { ideal: "environment" },
        frameRate: { ideal: 30, min: 15 },
        aspectRatio: { ideal: 16 / 9 },
      },
    },
  });

  // Fonction pour afficher le feedback visuel
  const showScanFeedback = (type: 'success' | 'duplicate' | 'error', message: string) => {
    setScanFeedback({ type, message });

    // Feedback sonore
    if (navigator.vibrate) {
      if (type === 'success') {
        navigator.vibrate(200);
      } else if (type === 'duplicate') {
        navigator.vibrate([100, 50, 100]);
      } else {
        navigator.vibrate([50, 50, 50]);
      }
    }

    // Feedback sonore (bip)
    if (type === 'success') {
      try {
        const AudioContextClass = window.AudioContext || (window as typeof window & { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const audioContext = new AudioContextClass();
        const oscillator = audioContext.createOscillator();
        const gainNode = audioContext.createGain();

        oscillator.connect(gainNode);
        gainNode.connect(audioContext.destination);

        oscillator.frequency.value = 800;
        oscillator.type = 'sine';

        gainNode.gain.setValueAtTime(0.3, audioContext.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.1);

        oscillator.start(audioContext.currentTime);
        oscillator.stop(audioContext.currentTime + 0.1);
      } catch {
        // Ignorer si audio non disponible
      }
    }

    // Masquer après 2 secondes
    setTimeout(() => {
      setScanFeedback({ type: null, message: '' });
    }, 2000);
  };

  const handleBatchScan = async (isbn: string) => {
    // Vérifier si déjà scanné
    const alreadyScanned = scannedBooks.some(book => book.isbn === isbn);

    if (alreadyScanned) {
      // Feedback doublon
      showScanFeedback('duplicate', 'Déjà scanné dans la pile !');
      setDuplicateWarning(true);
      setTimeout(() => setDuplicateWarning(false), 2000);
      return;
    }

    // Ajouter à la pile avec chargement
    const newBook: ScannedBook = {
      isbn,
      isLoading: true,
    };

    setScannedBooks(prev => [...prev, newBook]);

    // Feedback succès
    showScanFeedback('success', 'Livre ajouté à la sélection !');

    // Charger les métadonnées
    let metadata: Awaited<ReturnType<typeof fetchBookMetadata>>;
    try {
      metadata = await fetchBookMetadata(isbn);
    } catch (error) {
      const limited = isCatalogRateLimited(error);
      showScanFeedback('error', limited ? 'Limite de recherches atteinte' : 'Recherche indisponible');
      setScannedBooks(prev =>
        prev.map(book =>
          book.isbn === isbn
            ? {
                ...book,
                isLoading: false,
                error: limited ? RATE_LIMITED_SHORT_MESSAGE : 'Erreur de chargement',
              }
            : book
        )
      );
      return;
    }

    if (!metadata) {
      // Livre non trouvé
      showScanFeedback('error', 'ISBN non reconnu');
      setScannedBooks(prev =>
        prev.map(book =>
          book.isbn === isbn
            ? {
                ...book,
                isLoading: false,
                error: 'Livre introuvable'
              }
            : book
        )
      );
      return;
    }

    setScannedBooks(prev =>
      prev.map(book =>
        book.isbn === isbn
          ? {
              ...book,
              ...metadata,
              isLoading: false,
            }
          : book
      )
    );
  };

  const handleRemoveFromBatch = (isbn: string) => {
    setScannedBooks(prev => prev.filter(book => book.isbn !== isbn));
  };

  const handleResetBatch = () => {
    setScannedBooks([]);
    setDuplicateWarning(false);
  };

  const handleValidateBatch = () => {
    const isbns = scannedBooks.map(book => book.isbn);
    onBulkScanComplete?.(isbns);
  };

  const handleManualIsbn = (event: React.FormEvent) => {
    event.preventDefault();
    const isbn = cleanISBN(manualIsbn);
    if (!isbn) {
      setError('Saisissez un ISBN-10 ou ISBN-13 valide.');
      return;
    }

    setError(null);
    setManualIsbn('');
    if (mode === 'single') onDetected?.(isbn);
    else void handleBatchScan(isbn);
  };

  // Obtenir les infos de la caméra et détecter le support du flash
  useEffect(() => {
    if (cameraActive && ref.current && ref.current.srcObject) {
      const stream = ref.current.srcObject as MediaStream;
      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack) {
        const settings = videoTrack.getSettings();
        setCameraInfo(
          `${settings.width}x${settings.height} @${settings.frameRate || 30}fps`
        );

        // Détecter le support du flash/torch
        const capabilities = videoTrack.getCapabilities();
        if (capabilities && 'torch' in capabilities) {
          setTorchSupported(true);

          // Restaurer l'état du flash depuis localStorage si activé
          const savedTorchState = localStorage.getItem('kodeks_torch_enabled');
          if (savedTorchState === 'true') {
            videoTrack.applyConstraints({
              // @ts-expect-error: torch n'est pas dans les types TypeScript standard
              advanced: [{ torch: true }]
            }).catch(err => {
              console.error("Erreur restauration flash:", err);
              setTorchEnabled(false);
              localStorage.setItem('kodeks_torch_enabled', 'false');
            });
          }
        } else {
          setTorchSupported(false);
        }
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cameraActive, ref.current?.srcObject]);

  // Fonction pour activer/désactiver le flash avec persistance
  const toggleTorch = async () => {
    if (!ref.current || !ref.current.srcObject || !torchSupported) return;

    const stream = ref.current.srcObject as MediaStream;
    const videoTrack = stream.getVideoTracks()[0];

    try {
      const newTorchState = !torchEnabled;
      await videoTrack.applyConstraints({
        // @ts-expect-error: torch n'est pas dans les types TypeScript standard
        advanced: [{ torch: newTorchState }]
      });
      setTorchEnabled(newTorchState);

      // Sauvegarder la préférence dans localStorage
      localStorage.setItem('kodeks_torch_enabled', newTorchState.toString());
    } catch (error) {
      console.error("Erreur lors de l'activation du flash:", error);
    }
  };

  return (
    <section className="mx-auto grid max-w-xl gap-4" aria-label={mode === "single" ? "Scanner un livre" : "Scanner plusieurs livres"}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <Kicker>{mode === "single" ? "Scanner" : `Scan par lot · ${scannedBooks.length} livre${scannedBooks.length > 1 ? "s" : ""}`}</Kicker>
          <h1 className="mt-2 font-display text-[2rem] leading-none tracking-[-0.015em] text-ink">
            {mode === "single" ? "Visez le code-barres" : "Scannez votre pile"}
          </h1>
        </div>
        <IconButton label="Fermer le scanner" onClick={onClose}>
          <CloseIcon />
        </IconButton>
      </div>

      {cameraActive ? (
        <div className="relative overflow-hidden rounded-[16px] bg-[#121110] shadow-raised">
          <video ref={ref} className="block aspect-[4/3] max-h-[58vh] w-full object-cover" autoPlay playsInline muted />
          <div className="pointer-events-none absolute inset-0">
            {/* Viseur : cadre clair et trait de lecture rouge */}
            <div className="absolute left-1/2 top-1/2 h-[34%] w-[78%] -translate-x-1/2 -translate-y-1/2 rounded-[12px] shadow-[0_0_0_9999px_rgb(0_0_0/38%)]">
              <span className="absolute -left-px -top-px size-7 rounded-tl-[12px] border-l-[3px] border-t-[3px] border-white" />
              <span className="absolute -right-px -top-px size-7 rounded-tr-[12px] border-r-[3px] border-t-[3px] border-white" />
              <span className="absolute -bottom-px -left-px size-7 rounded-bl-[12px] border-b-[3px] border-l-[3px] border-white" />
              <span className="absolute -bottom-px -right-px size-7 rounded-br-[12px] border-b-[3px] border-r-[3px] border-white" />
              <span className="absolute inset-x-4 top-1/2 h-0.5 -translate-y-1/2 rounded-full bg-[#ff6a47] motion-safe:animate-pulse" />
            </div>
            <p className="absolute inset-x-0 top-3 text-center font-ui text-[13px] font-semibold text-white drop-shadow">
              Placez le code-barres dans le cadre
            </p>
            {cameraInfo && (
              <p className="absolute bottom-3 left-3 rounded-full bg-black/55 px-2.5 py-1 font-ui text-[11px] text-white">{cameraInfo}</p>
            )}

            {mode === "batch" && scannedBooks.length > 0 && (
              <p className="k-ui absolute left-3 top-10 rounded-full bg-white px-3 py-1 font-ui text-sm font-semibold text-[#121110] shadow">
                {scannedBooks.length} livre{scannedBooks.length > 1 ? "s" : ""}
              </p>
            )}

            {torchSupported && (
              <button
                type="button"
                onClick={toggleTorch}
                aria-pressed={torchEnabled}
                aria-label={torchEnabled ? "Éteindre le flash" : "Allumer le flash"}
                title={torchEnabled ? "Éteindre le flash" : "Allumer le flash"}
                className={`k-ui pointer-events-auto absolute bottom-3 right-3 grid size-12 place-items-center rounded-full shadow-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                  torchEnabled ? "bg-white text-[#121110]" : "bg-black/60 text-white hover:bg-black/75"
                }`}
              >
                <Flashlight size={24} weight={torchEnabled ? "fill" : "regular"} />
              </button>
            )}

            {scanFeedback.type && (
              <div
                role="status"
                aria-live="assertive"
                className={`k-ui absolute bottom-16 left-1/2 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full px-4 py-2.5 font-ui text-sm font-semibold shadow-lg ${
                  scanFeedback.type === "success"
                    ? "bg-white text-[#121110]"
                    : scanFeedback.type === "duplicate"
                      ? "bg-[#f3f0e8] text-[#121110]"
                      : "bg-[#b3261e] text-white"
                }`}
              >
                {scanFeedback.type === "success" && <CheckIcon size={18} />}
                {scanFeedback.type === "duplicate" && <InfoIcon />}
                {scanFeedback.type === "error" && <CloseIcon size={18} />}
                {scanFeedback.message}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="grid aspect-[4/3] place-items-center rounded-[16px] border border-rule bg-surface text-center">
          <div className="grid justify-items-center gap-2 px-6">
            <CameraIcon size={40} className="text-ink-3" />
            <p className="font-display text-[20px] text-ink">Caméra coupée</p>
            <p className="font-text text-[14px] text-ink-2">Rallumez-la pour scanner, ou saisissez l'ISBN ci-dessous.</p>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="secondary"
          size="sm"
          icon={<CameraIcon />}
          onClick={() => {
            setCameraActive(!cameraActive);
            setError(null);
          }}
        >
          {cameraActive ? "Couper la caméra" : "Rallumer la caméra"}
        </Button>
        <Button variant="link" size="sm" aria-expanded={helpVisible} onClick={() => setHelpVisible(!helpVisible)}>
          {helpVisible ? "Masquer les conseils" : "Conseils"}
        </Button>
      </div>

      {helpVisible && (
        <Notice>
          Le code-barres ISBN est au dos du livre. Tenez le téléphone stable, à 15 cm environ, dans un endroit bien
          éclairé (le flash aide).{mode === "batch" ? " Scannez les livres l'un après l'autre, puis validez le lot." : ""}
        </Notice>
      )}

      {duplicateWarning && mode === "batch" && <Notice>Ce livre est déjà dans votre pile.</Notice>}

      {error && (
        <Notice tone="error">
          {error} Vous pouvez aussi saisir l'ISBN ci-dessous.
        </Notice>
      )}

      <form onSubmit={handleManualIsbn} className="grid grid-cols-[1fr_auto] items-end gap-2">
        <TextField
          label="Ou saisissez l'ISBN"
          inputMode="numeric"
          placeholder="978…"
          value={manualIsbn}
          onChange={(event) => setManualIsbn(event.target.value)}
        />
        <Button type="submit" variant="secondary">
          Valider
        </Button>
      </form>

      {mode === "batch" && scannedBooks.length > 0 && (
        <div className="grid gap-3">
          <div className="k-action-bar sticky bottom-[calc(72px+env(safe-area-inset-bottom))] z-20 flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-rule bg-surface px-4 py-3 shadow-raised md:bottom-4">
            <span className="font-ui text-[13.5px] text-ink-2">
              {scannedBooks.length} livre{scannedBooks.length > 1 ? "s" : ""} scanné{scannedBooks.length > 1 ? "s" : ""}
            </span>
            <span className="flex gap-2">
              <Button variant="ghost" size="sm" onClick={handleResetBatch}>
                Tout retirer
              </Button>
              <Button size="sm" icon={<CheckIcon />} onClick={handleValidateBatch}>
                Valider le lot
              </Button>
            </span>
          </div>
          <ul className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none]" aria-label="Pile de livres scannés">
            {scannedBooks.map((book) => (
              <ScannedBookMiniCard key={book.isbn} book={book} onRemove={() => handleRemoveFromBatch(book.isbn)} />
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
