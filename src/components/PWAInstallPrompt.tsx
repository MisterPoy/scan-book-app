import { DownloadSimple } from "phosphor-react";
import { usePWA } from "../hooks/usePWA";

/**
 * Bouton discret d'installation de l'application, tant qu'elle n'est pas
 * installée. Placé dans la pile flottante (voir App.tsx). L'option
 * existe aussi dans les réglages.
 */
export default function PWAInstallPrompt() {
  const { isInstallable, isInstalled, installPWA } = usePWA();

  if (!isInstallable || isInstalled) return null;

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
