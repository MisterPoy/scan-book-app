import { useSyncExternalStore } from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

/*
 * Proposition d'installation, captée une seule fois pour toute l'app.
 *
 * Chrome n'envoie « beforeinstallprompt » qu'une fois par page, et dès qu'il
 * juge l'app installable (il vérifie lui-même le service worker). L'écoute
 * démarre donc au chargement du module (importé tout en haut de main.tsx),
 * et chaque composant lit le même état : bouton flottant, Réglages…
 * Avant le 02/12/2026, chaque composant écoutait de son côté et l'événement
 * était ignoré tant que le service worker n'était pas actif, ce qui est le
 * cas à la première visite : aucune proposition sur ordinateur.
 */

interface PWAState {
  deferred: BeforeInstallPromptEvent | null;
  installed: boolean;
}

function detectInstalled(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return ["standalone", "fullscreen", "minimal-ui"].some(
    (mode) => window.matchMedia(`(display-mode: ${mode})`).matches,
  );
}

let state: PWAState = { deferred: null, installed: detectInstalled() };
const listeners = new Set<() => void>();

function setState(next: Partial<PWAState>) {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
}

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    setState({ deferred: event as BeforeInstallPromptEvent });
  });
  window.addEventListener("appinstalled", () => setState({ deferred: null, installed: true }));
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const getSnapshot = () => state;

/** Ouvre la fenêtre d'installation du navigateur ; true si acceptée. */
async function installPWA(): Promise<boolean> {
  const event = state.deferred;
  if (!event) return false;
  try {
    await event.prompt();
    const choice = await event.userChoice;
    // Un événement ne sert qu'une fois.
    setState({ deferred: null, installed: choice.outcome === "accepted" || state.installed });
    return choice.outcome === "accepted";
  } catch (error) {
    console.error("Erreur lors de l'installation :", error);
    return false;
  }
}

export function usePWA() {
  const current = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  return {
    isInstallable: current.deferred !== null && !current.installed,
    isInstalled: current.installed,
    installPWA,
  };
}
