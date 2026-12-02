import type { ReactNode } from "react";
import { il } from "./palette";
import { Board, Bookend, Lying, Plant, Shade, Spine } from "./parts";

/**
 * Scènes des pages vides (planche validée le 02/12/2026, sans signet).
 * Chacune occupe le repère 0 26 240 124. Usage : <Illustration><SceneX /></Illustration>.
 * Ces scènes sont réservées aux pages vides : le fond utilise ses propres
 * motifs (motifs.tsx), jamais celles-ci.
 */

/** Cadre commun d'une scène : décoratif par défaut, ou image décrite si `label`. */
export function Illustration({ children, label, className = "" }: { children: ReactNode; label?: string; className?: string }) {
  return (
    <svg
      viewBox="0 26 240 124"
      className={`h-auto w-full max-w-[220px] ${className}`}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      {children}
    </svg>
  );
}

/** Collection vide : une plante, deux livres couchés, un serre-livre. */
export function SceneEmptyCollection() {
  return (
    <>
      <Plant x={36} />
      <Lying x={104} y={116} w={72} h={12} color="navy" />
      <Lying x={110} y={105} w={58} h={11} color="cream" />
      <Bookend x={186} />
      <Board />
    </>
  );
}

/** Liste d'envies vide : une pile de livres fermés, une tasse. */
export function SceneEmptyWishlist() {
  return (
    <>
      <Lying x={64} y={116} w={94} h={12} color="wine" />
      <Lying x={70} y={104} w={82} h={12} color="green" />
      <Lying x={66} y={93} w={88} h={11} color="cream" />
      <g className="k-il-cut">
        <rect x={172} y={102} width={24} height={26} rx={4} fill={il("sand")} />
        <path d="M196 108h3.5a7 7 0 0 1 0 14H196" fill="none" stroke={il("sand")} strokeWidth={4.5} />
      </g>
      <Board />
    </>
  );
}

/** Aucune série : les tomes 1 et 3, la place du 2 en pointillés. */
export function SceneNoSeries() {
  const number = { textAnchor: "middle" as const, fontFamily: "Gloock, Georgia, serif", fontSize: 16 };
  return (
    <>
      <Spine x={80} w={26} h={70} color="navy" />
      <rect x={110} y={58} width={26} height={70} rx={2.5} fill="none" stroke={il("sand")} strokeWidth={2.4} strokeDasharray="5 4" />
      <Spine x={140} w={26} h={70} color="navy" />
      <text x={93} y={108} fill={il("cream")} {...number}>1</text>
      <text x={123} y={108} fill={il("sand")} {...number}>2</text>
      <text x={153} y={108} fill={il("cream")} {...number}>3</text>
      <Board x={56} w={128} />
    </>
  );
}

/** Aucun résultat : un livre ouvert aux pages blanches, une loupe. */
export function SceneNoResults() {
  return (
    <>
      <Shade cx={120} rx={72} y={132} />
      <g className="k-il-cut">
        <path d="M54 72v56c24-7 48-6 66 4 18-10 42-11 66-4V72z" fill={il("wine")} />
      </g>
      <g className="k-il-cut">
        <path d="M120 70c-17-9-41-10-62-5v58c21-5 45-4 62 5z" fill={il("cream")} />
        <path d="M120 70c17-9 41-10 62-5v58c-21-5-45-4-62 5z" fill={il("sand")} />
      </g>
      <g className="k-il-cut">
        <circle cx={186} cy={50} r={15} fill="none" stroke={il("dark")} strokeWidth={5.5} />
        <rect x={194} y={58} width={8} height={26} rx={3.5} transform="rotate(-42 198 62)" fill={il("ochre")} />
      </g>
    </>
  );
}

/** Hors ligne : une lampe de lecture éteinte au-dessus de deux livres. */
export function SceneOffline() {
  return (
    <>
      <Lying x={64} y={114} w={88} h={14} color="green" />
      <Lying x={72} y={103} w={70} h={11} color="cream" />
      <g className="k-il-cut">
        <ellipse cx={186} cy={125} rx={17} ry={4.5} fill={il("dark")} />
        <path d="M186 124V74l-30-20" fill="none" stroke={il("dark")} strokeWidth={4.5} strokeLinecap="round" strokeLinejoin="round" />
        <g transform="translate(156 54) rotate(38)">
          <path d="M-6 -2h12l11 24h-34z" fill={il("wine")} />
        </g>
      </g>
      <Board />
    </>
  );
}

/** Erreur : un livre tombé de l'étagère. */
export function SceneError() {
  return (
    <>
      <Board x={30} w={150} y={92} />
      <Spine x={38} w={18} h={54} color="wine" base={92} />
      <Spine x={58} w={22} h={62} color="ochre" base={92} />
      <Spine x={82} w={16} h={50} color="navy" base={92} />
      <g transform="rotate(-24 128 92)">
        <Spine x={116} w={18} h={58} color="green" base={92} />
      </g>
      <Spine x={150} w={20} h={56} color="dark" base={92} />
      <Shade cx={150} rx={50} y={134} />
      <g transform="rotate(-9 158 124)">
        <Lying x={120} y={118} w={70} h={12} color="cream" />
      </g>
    </>
  );
}

/** Bienvenue : une étagère à moitié remplie, un serre-livre, une plante. */
export function SceneWelcome() {
  return (
    <>
      <Spine x={28} w={18} h={58} color="green" />
      <Spine x={48} w={22} h={70} color="wine" />
      <Spine x={72} w={16} h={52} color="cream" />
      <g transform="rotate(12 96 128)">
        <Spine x={96} w={18} h={62} color="navy" />
      </g>
      <Bookend x={126} />
      <Plant x={176} />
      <Board />
    </>
  );
}
