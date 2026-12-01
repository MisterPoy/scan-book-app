import { useId } from "react";

/**
 * Logo Kodeks validé le 01/12/2026 : le pictogramme historique (trois livres
 * sur l'étagère) à 76 % d'un carré à arrondi moyen (21 %), avec le signet rouge.
 * « adaptive » suit le thème (carré clair en sombre) ; « fixed » garde le
 * carré noir (icône d'app, onglet).
 */
interface KodeksLogoProps {
  size?: number;
  variant?: "adaptive" | "fixed";
  className?: string;
  /** Texte pour les lecteurs d'écran ; vide = décoratif (nom affiché à côté). */
  label?: string;
}

const FIXED = { square: "#121110", books: "#f3f0e8", ribbon: "#c2331a" };
const ADAPTIVE = { square: "var(--k-ink)", books: "var(--k-paper)", ribbon: "var(--k-action)" };

export function KodeksPictogram({ books, cut }: { books: string; cut: string }) {
  return (
    <g fill={books}>
      <rect x="58" y="92" width="72" height="266" rx="12" />
      <rect x="150" y="44" width="82" height="314" rx="12" />
      <rect x="289" y="82" width="72" height="266" rx="12" transform="rotate(-14 325 215)" />
      <rect x="18" y="372" width="404" height="28" rx="14" />
      <g fill={cut}>
        <rect x="65" y="150" width="58" height="10" rx="5" />
        <rect x="65" y="308" width="58" height="10" rx="5" />
        <rect x="158" y="86" width="66" height="10" rx="5" />
        <rect x="158" y="112" width="66" height="10" rx="5" />
        <rect x="166" y="278" width="50" height="28" rx="9" />
        <g transform="rotate(-14 325 215)">
          <rect x="297" y="116" width="56" height="10" rx="5" />
          <rect x="297" y="140" width="56" height="10" rx="5" />
          <rect x="302" y="294" width="46" height="28" rx="9" />
        </g>
      </g>
    </g>
  );
}

export default function KodeksLogo({ size = 32, variant = "adaptive", className, label }: KodeksLogoProps) {
  const colors = variant === "fixed" ? FIXED : ADAPTIVE;
  const titleId = useId();
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className={className}
      role={label ? "img" : undefined}
      aria-labelledby={label ? titleId : undefined}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      {label && <title id={titleId}>{label}</title>}
      <rect width="100" height="100" rx="21" fill={colors.square} />
      <svg x="12" y="11.6" width="76" height="76" viewBox="0 0 440 440">
        <KodeksPictogram books={colors.books} cut={colors.square} />
      </svg>
      <path d="M77.5 0h8.5v20l-4.25-4L77.5 20z" fill={colors.ribbon} />
    </svg>
  );
}

/** Logo et nom, cliquable vers l'accueil par le parent. */
export function KodeksBrand({ size = 30 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <KodeksLogo size={size} />
      <span className="font-display text-[1.45rem] leading-none tracking-[-0.01em] text-ink">Kodeks</span>
    </span>
  );
}
