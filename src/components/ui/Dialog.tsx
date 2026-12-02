import { useEffect, useId, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useFocusTrap } from "../../hooks/useFocusTrap";
import { IconButton } from "./Button";
import { useBackButtonClose } from "../../hooks/useBackButtonClose";

/** Empêche la page derrière la fenêtre de défiler. */
function useScrollLock(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [active]);
}

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  /** Boutons du bas, toujours visibles. */
  footer?: ReactNode;
  size?: "sm" | "md" | "lg";
  /** Empêche la fermeture pendant une action en cours. */
  busy?: boolean;
  /** Motif de fond (src/illustrations), estompé dans le coin du panneau. */
  motif?: ReactNode;
}

const WIDTHS = { sm: "sm:max-w-md", md: "sm:max-w-xl", lg: "sm:max-w-3xl" };

/**
 * Fenêtre accessible : panneau du bas sur mobile, centrée sur ordinateur ;
 * focus gardé à l'intérieur, Échap, bouton Retour du téléphone et clic à
 * côté la ferment.
 */
export default function Dialog({ open, onClose, title, description, children, footer, size = "md", busy = false, motif }: DialogProps) {
  const panelRef = useFocusTrap<HTMLDivElement>(open);
  const titleId = useId();
  const descriptionId = useId();
  const requestClose = () => {
    if (!busy) onClose();
  };
  useBackButtonClose(open, requestClose);
  useScrollLock(open);

  useEffect(() => {
    const panel = panelRef.current;
    if (!open || !panel) return;
    const handle = () => requestClose();
    panel.addEventListener("modal-close-request", handle);
    return () => panel.removeEventListener("modal-close-request", handle);
  });

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center bg-[rgb(18_17_16/55%)] backdrop-blur-[2px] sm:items-center sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) requestClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        className={`relative isolate flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-rule bg-surface text-ink shadow-raised sm:rounded-2xl ${WIDTHS[size]}`}
      >
        {motif && (
          <div aria-hidden="true" className="pointer-events-none absolute -bottom-8 -right-16 -z-10 w-72 sm:w-80">
            {motif}
          </div>
        )}
        <header className="flex items-start gap-3 border-b border-rule px-5 pb-4 pt-5">
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="font-display text-[1.6rem] leading-tight tracking-[-0.01em]">
              {title}
            </h2>
            {description && (
              <p id={descriptionId} className="mt-1 font-text text-[15px] text-ink-2">
                {description}
              </p>
            )}
          </div>
          <IconButton label="Fermer" onClick={requestClose} disabled={busy} className="-mr-2 -mt-1">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </IconButton>
        </header>
        {children && <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">{children}</div>}
        {footer && (
          <footer className="flex flex-col-reverse gap-2 border-t border-rule px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4 sm:flex-row sm:justify-end">
            {footer}
          </footer>
        )}
      </div>
    </div>,
    document.body,
  );
}
