import { useEffect, useId, type ReactNode } from "react";
import Button from "../../components/ui/Button";
import { Kicker } from "../../components/ui/Display";
import { BackIcon } from "../../components/ui/icons";
import { useBackButtonClose } from "../../hooks/useBackButtonClose";
import { useFocusTrap } from "../../hooks/useFocusTrap";

interface AdminScreenProps {
  title: string;
  onClose: () => void;
  /** Action principale à droite de l'en-tête (rafraîchir, créer…). */
  action?: ReactNode;
  children: ReactNode;
}

/**
 * Écran plein d'administration : en-tête fixe avec Retour, fermeture par
 * Échap ou le bouton Retour du téléphone, page dessous figée.
 */
export default function AdminScreen({ title, onClose, action, children }: AdminScreenProps) {
  const titleId = useId();
  const panelRef = useFocusTrap<HTMLDivElement>(true);
  useBackButtonClose(true, onClose);

  useEffect(() => {
    const panel = panelRef.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // Échap (dans cet écran, pas dans une fenêtre ouverte par-dessus) ferme l'écran.
    panel?.addEventListener("modal-close-request", onClose);
    return () => {
      document.body.style.overflow = previousOverflow;
      panel?.removeEventListener("modal-close-request", onClose);
    };
  }, [onClose, panelRef]);

  return (
    <div
      ref={panelRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="k-ui fixed inset-0 z-50 overflow-y-auto bg-paper font-text text-ink outline-none"
    >
      <header className="sticky top-0 z-10 border-b border-rule bg-paper/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2.5 md:px-6">
          <Button variant="ghost" size="sm" icon={<BackIcon />} onClick={onClose}>
            Retour
          </Button>
          <div className="min-w-0 flex-1">
            <Kicker>Administration</Kicker>
            <h1 id={titleId} className="mt-1 truncate font-display text-[22px] leading-none text-ink">
              {title}
            </h1>
          </div>
          {action}
        </div>
      </header>
      <div className="mx-auto max-w-6xl px-4 pb-16 pt-6 md:px-6">{children}</div>
    </div>
  );
}
