import { useEffect, useRef } from "react";

/**
 * Le bouton Retour du téléphone ferme la fenêtre au lieu de quitter la page :
 * une entrée d'historique est ajoutée à l'ouverture et retirée à la fermeture.
 */
export function useBackButtonClose(open: boolean, onClose: () => void) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const marker = `fenetre-${Math.random().toString(36).slice(2)}`;
    let closedByHistory = false;
    window.history.pushState({ ...window.history.state, kodeksDialog: marker }, "");

    const handlePopState = () => {
      if (window.history.state?.kodeksDialog !== marker) {
        closedByHistory = true;
        onCloseRef.current();
      }
    };
    window.addEventListener("popstate", handlePopState);
    return () => {
      window.removeEventListener("popstate", handlePopState);
      if (closedByHistory) return;
      // Fermée par l'interface : on retire l'entrée ajoutée. Vérifié au tour
      // suivant, car un remontage immédiat (mode strict de React, autre
      // fenêtre) a pu poser sa propre entrée entre-temps.
      window.setTimeout(() => {
        if (window.history.state?.kodeksDialog === marker) window.history.back();
      }, 0);
    };
  }, [open]);
}
