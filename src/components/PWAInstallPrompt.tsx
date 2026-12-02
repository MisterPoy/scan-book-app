import { useState } from "react";
import { DownloadSimple } from "phosphor-react";
import { usePWA } from "../hooks/usePWA";
import KodeksLogo from "./brand/KodeksLogo";
import { CloseIcon } from "./ui/icons";

const LATER_KEY = "kodeks-installer-plus-tard";
const LATER_DAYS = 14;

function postponedRecently(): boolean {
  try {
    const at = Number(localStorage.getItem(LATER_KEY) || 0);
    return Date.now() - at < LATER_DAYS * 24 * 60 * 60 * 1000;
  } catch {
    return false;
  }
}

/**
 * Proposition d'installation, dans la pile flottante (au-dessus des onglets).
 * D'abord une petite carte qui explique l'intérêt ; « Plus tard » la réduit
 * en simple bouton « Installer l'app » pendant 14 jours. L'option reste aussi
 * dans les Réglages.
 */
export default function PWAInstallPrompt() {
  const { isInstallable, isInstalled, installPWA } = usePWA();
  const [compact, setCompact] = useState(postponedRecently);

  if (!isInstallable || isInstalled) return null;

  if (compact) {
    return (
      <button
        type="button"
        onClick={() => void installPWA()}
        title="Installer l'application sur votre appareil"
        className="k-ui pointer-events-auto inline-flex min-h-11 items-center gap-2 rounded-full border border-ink bg-surface px-4 font-ui text-sm font-semibold text-ink shadow-raised transition-colors hover:bg-ink hover:text-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        <DownloadSimple size={18} weight="bold" aria-hidden="true" />
        Installer l'app
      </button>
    );
  }

  return (
    <section
      aria-labelledby="installer-kodeks"
      className="k-ui pointer-events-auto relative w-[min(22rem,calc(100vw-2rem))] rounded-2xl border border-rule bg-surface p-4 pr-11 shadow-raised"
    >
      <button
        type="button"
        onClick={() => {
          try {
            localStorage.setItem(LATER_KEY, String(Date.now()));
          } catch {
            // Sans stockage, la carte reviendra à la prochaine visite.
          }
          setCompact(true);
        }}
        aria-label="Plus tard"
        title="Plus tard"
        className="absolute right-2 top-2 grid size-9 place-items-center rounded-full text-ink-3 transition-colors hover:bg-select hover:text-ink focus-visible:outline-2 focus-visible:outline-ink"
      >
        <CloseIcon className="size-4" />
      </button>
      <div className="flex items-start gap-3">
        <KodeksLogo size={40} variant="fixed" className="shrink-0" />
        <div className="min-w-0">
          <h2 id="installer-kodeks" className="font-display text-[1.25rem] leading-tight text-ink">
            Installer Kodeks
          </h2>
          <p className="mt-1 font-text text-[14px] leading-snug text-ink-2">
            Une icône sur votre écran ou votre bureau : Kodeks s'ouvre comme une application, même hors ligne.
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={() => void installPWA()}
        className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-[10px] bg-action px-4 font-ui text-[15px] font-semibold text-on-action transition-colors hover:bg-action-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        <DownloadSimple size={18} weight="bold" aria-hidden="true" />
        Installer
      </button>
    </section>
  );
}
