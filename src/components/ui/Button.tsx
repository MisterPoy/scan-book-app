import type { ButtonHTMLAttributes, ReactNode, Ref } from "react";

import { buttonClasses, type ButtonSize, type ButtonVariant } from "./buttonStyles";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Affiche une roue et bloque le bouton pendant une action. */
  loading?: boolean;
  /** Texte affiché pendant le chargement (par défaut, le libellé). */
  loadingLabel?: ReactNode;
  icon?: ReactNode;
  block?: boolean;
  ref?: Ref<HTMLButtonElement>;
}

export function Spinner({ className = "" }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block size-4 animate-spin rounded-full border-2 border-current border-r-transparent ${className}`}
    />
  );
}

export default function Button({
  variant = "primary",
  size = "md",
  loading = false,
  loadingLabel,
  icon,
  block = false,
  disabled,
  className = "",
  children,
  type = "button",
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`${buttonClasses(variant, size, block)} ${className}`}
      {...rest}
    >
      {loading ? <Spinner /> : icon}
      {loading && loadingLabel ? loadingLabel : children}
    </button>
  );
}

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Obligatoire : le bouton n'a pas de texte visible. */
  label: string;
  ref?: Ref<HTMLButtonElement>;
}

/** Bouton icône de 44 px, avec libellé pour les lecteurs d'écran et en infobulle. */
export function IconButton({ label, className = "", children, type = "button", ...rest }: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={
        "k-ui inline-grid size-11 shrink-0 place-items-center rounded-[10px] text-ink transition-colors duration-200 " +
        "hover:bg-ink/[0.07] active:bg-ink/[0.12] focus-visible:outline-2 focus-visible:outline-offset-2 " +
        "focus-visible:outline-action disabled:cursor-not-allowed disabled:opacity-40 [&_svg]:size-[22px] " +
        className
      }
      {...rest}
    >
      {children}
    </button>
  );
}
