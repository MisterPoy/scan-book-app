import { useEffect, useLayoutEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router";

const STORAGE_KEY = "kodeks-scroll";
const RESTORE_TIMEOUT_MS = 1500;

function readPositions(): Record<string, number> {
  try {
    return JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "{}") as Record<string, number>;
  } catch {
    return {};
  }
}

/**
 * Défilement entre les pages, pour toute l'app :
 * - une nouvelle page (lien, livre touché, onglet) s'ouvre en haut ;
 * - Retour (bouton de l'app ou du téléphone) revient à l'endroit quitté,
 *   même si la liste met un instant à se reconstruire.
 * Les positions sont gardées pour la session de l'onglet.
 */
export default function ScrollManager() {
  const location = useLocation();
  const navigationType = useNavigationType();
  const positions = useRef<Record<string, number>>(readPositions());
  const currentKey = useRef(location.key);
  const previousPath = useRef(location.pathname);

  useEffect(() => {
    if ("scrollRestoration" in window.history) window.history.scrollRestoration = "manual";
  }, []);

  // Mémorise la position de la page affichée au fil du défilement.
  useEffect(() => {
    let frame = 0;
    const remember = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        positions.current[currentKey.current] = window.scrollY;
        try {
          sessionStorage.setItem(STORAGE_KEY, JSON.stringify(positions.current));
        } catch {
          // Stockage indisponible : la position est gardée en mémoire seulement.
        }
      });
    };
    window.addEventListener("scroll", remember, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", remember);
    };
  }, []);

  useLayoutEffect(() => {
    const samePage = previousPath.current === location.pathname;
    currentKey.current = location.key;
    previousPath.current = location.pathname;

    if (navigationType !== "POP") {
      // Même page (filtre, recherche) : on ne bouge pas. Nouvelle page : en haut.
      if (!samePage) window.scrollTo({ top: 0, behavior: "auto" });
      return;
    }

    const target = positions.current[location.key] ?? 0;
    window.scrollTo({ top: target, behavior: "auto" });
    if (target === 0) return;

    // La page peut encore se construire (collection, résultats) : on réessaie
    // jusqu'à pouvoir atteindre la position, sauf si l'utilisateur défile.
    const started = performance.now();
    let frame = 0;
    let cancelled = false;
    const stop = () => {
      cancelled = true;
    };
    window.addEventListener("wheel", stop, { passive: true, once: true });
    window.addEventListener("touchstart", stop, { passive: true, once: true });
    const retry = () => {
      if (cancelled) return;
      if (Math.abs(window.scrollY - target) <= 2) return;
      window.scrollTo({ top: target, behavior: "auto" });
      if (performance.now() - started < RESTORE_TIMEOUT_MS) frame = requestAnimationFrame(retry);
    };
    frame = requestAnimationFrame(retry);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("wheel", stop);
      window.removeEventListener("touchstart", stop);
    };
  }, [location.key, location.pathname, navigationType]);

  return null;
}
