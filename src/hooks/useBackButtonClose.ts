import { useEffect, useRef } from "react";

/**
 * Le bouton Retour du téléphone ferme la fenêtre au lieu de quitter la page :
 * une entrée d'historique est ajoutée à l'ouverture et retirée à la fermeture.
 */
export function useBackButtonClose(open: boolean, onClose: () => void) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const markerRef = useRef<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const marker = `fenetre-${Math.random().toString(36).slice(2)}`;
    markerRef.current = marker;
    window.history.pushState({ ...window.history.state, kodeksDialog: marker }, "");

    const handlePopState = () => {
      if (window.history.state?.kodeksDialog !== marker) {
        markerRef.current = null;
        onCloseRef.current();
      }
    };
    window.addEventListener("popstate", handlePopState);
    return () => {
      window.removeEventListener("popstate", handlePopState);
      // Fermée par l'interface : on retire l'entrée ajoutée.
      if (markerRef.current === marker && window.history.state?.kodeksDialog === marker) {
        markerRef.current = null;
        window.history.back();
      }
    };
  }, [open]);
}
