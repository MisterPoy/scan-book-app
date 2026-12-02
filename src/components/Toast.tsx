import { useEffect, useRef } from "react";
import { AlertIcon, CheckIcon, CloseIcon } from "./ui/icons";

export interface ToastProps {
  message: string;
  type: "success" | "error" | "warning" | "info";
  isVisible: boolean;
  onClose: () => void;
  duration?: number;
}

/**
 * Notification courte en haut de l'écran. Neutre par défaut ; seule une
 * erreur passe au rouge, toujours avec son icône. Un fin trait indique le
 * temps avant fermeture automatique.
 */
export default function Toast({ message, type, isVisible, onClose, duration }: ToastProps) {
  const error = type === "error";
  // Les erreurs restent un peu plus longtemps à l'écran.
  const shownFor = duration ?? (error ? 7000 : 5000);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  // Le délai repart à chaque nouveau message, pas à chaque rendu de la page.
  useEffect(() => {
    if (!isVisible || shownFor <= 0) return;
    const timer = setTimeout(() => onCloseRef.current(), shownFor);
    return () => clearTimeout(timer);
  }, [isVisible, message, type, shownFor]);

  if (!isVisible) return null;

  const icon =
    type === "success" ? (
      <CheckIcon className="size-[18px]" />
    ) : type === "info" ? (
      <svg viewBox="0 0 24 24" className="size-[18px]" aria-hidden="true">
        <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="1.75" />
        <path d="M12 11v6M12 7.5v.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
    ) : (
      <AlertIcon className="size-[18px]" />
    );

  return (
    <div
      key={`${type}:${message}`}
      className="k-ui k-toast fixed inset-x-3 top-3 z-[60] mx-auto max-w-md sm:left-auto sm:right-4 sm:top-4 sm:mx-0 sm:w-[24rem]"
      role={error ? "alert" : "status"}
      aria-live={error ? "assertive" : "polite"}
      aria-atomic="true"
    >
      <div
        className={`relative flex items-start gap-3 overflow-hidden rounded-[12px] border bg-surface py-3 pl-3.5 pr-2 shadow-raised ${
          error ? "border-danger/50" : "border-rule"
        }`}
      >
        <span
          className={`mt-px grid size-7 shrink-0 place-items-center rounded-full ${
            error ? "bg-danger/10 text-danger" : "bg-info text-ink"
          }`}
        >
          {icon}
        </span>
        <p className={`min-w-0 flex-1 self-center font-ui text-[14px] leading-snug ${error ? "text-danger" : "text-ink"}`}>
          {message}
        </p>
        <button
          type="button"
          onClick={onClose}
          className="grid size-9 shrink-0 place-items-center rounded-full text-ink-3 transition-colors hover:bg-select hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ink"
          aria-label="Fermer la notification"
        >
          <CloseIcon className="size-4" />
        </button>
        {shownFor > 0 && (
          <span
            aria-hidden="true"
            className={`k-toast-timer absolute inset-x-0 bottom-0 h-[2px] ${error ? "bg-danger/60" : "bg-ink/25"}`}
            style={{ animationDuration: `${shownFor}ms` }}
          />
        )}
      </div>
    </div>
  );
}
