/**
 * Formes de base des illustrations de Kodeks (aplats découpés).
 *
 * Toutes les couleurs passent par les variables --il-* (design-tokens.css),
 * qui changent avec le thème clair / sombre. Repère commun des dessins :
 * 240 de large, sol (planche) à y = 128 pour les scènes.
 * Règles : voir docs/ILLUSTRATIONS.md (pas de signet, pas de traits
 * rayonnants, objets physiquement cohérents).
 */

import { il, type IlColor } from "./palette";

const LIGHT_BAND = "rgb(255 255 255 / 55%)";
const DARK_BAND = "rgb(18 17 16 / 30%)";
/** Filets clairs sur un livre foncé, foncés sur un livre clair. */
const bandFor = (color: IlColor) => (color === "cream" || color === "sand" ? DARK_BAND : LIGHT_BAND);

/** Planche d'étagère. */
export function Board({ x = 20, w = 200, y = 128 }: { x?: number; w?: number; y?: number }) {
  return <rect x={x} y={y} width={w} height={5} rx={2.5} fill={il("board")} />;
}

/** Ombre portée au sol, très douce. */
export function Shade({ cx, rx, y = 136 }: { cx: number; rx: number; y?: number }) {
  return <ellipse cx={cx} cy={y} rx={rx} ry={3.5} fill="var(--il-shade)" />;
}

/** Livre debout vu de dos, avec ses filets ; posé sur `base`. */
export function Spine({ x, w, h, color, base = 128 }: { x: number; w: number; h: number; color: IlColor; base?: number }) {
  const band = bandFor(color);
  return (
    <g className="k-il-cut">
      <rect x={x} y={base - h} width={w} height={h} rx={2.5} fill={il(color)} />
      <rect x={x + 3} y={base - h + 8} width={w - 6} height={2.2} fill={band} />
      <rect x={x + 3} y={base - h + 13} width={w - 6} height={2.2} fill={band} />
      <rect x={x + 3} y={base - 14} width={w - 6} height={2.2} fill={band} />
    </g>
  );
}

/** Livre couché vu de la tranche (dos face à nous). */
export function Lying({ x, y, w, h, color }: { x: number; y: number; w: number; h: number; color: IlColor }) {
  const band = bandFor(color);
  return (
    <g className="k-il-cut">
      <rect x={x} y={y} width={w} height={h} rx={2.5} fill={il(color)} />
      <rect x={x + 6} y={y + 2.5} width={2.2} height={h - 5} fill={band} />
      <rect x={x + w - 9} y={y + 2.5} width={2.2} height={h - 5} fill={band} />
    </g>
  );
}

/** Plante en pot, posée sur la planche (pot de x à x + 22). */
export function Plant({ x }: { x: number }) {
  return (
    <>
      <g className="k-il-cut">
        <ellipse cx={x + 5} cy={96} rx={5} ry={14} transform={`rotate(-28 ${x + 5} 96)`} fill={il("green")} />
        <ellipse cx={x + 17} cy={94} rx={5} ry={14} transform={`rotate(24 ${x + 17} 94)`} fill={il("green")} />
        <ellipse cx={x + 11} cy={88} rx={4.5} ry={14} fill={il("green")} />
      </g>
      <g className="k-il-cut">
        <path d={`M${x} 108h22l-3 20h-16z`} fill={il("ochre")} />
        <rect x={x - 2} y={104} width={26} height={6} rx={2} fill={il("ochre")} />
      </g>
    </>
  );
}

/** Serre-livre en équerre. */
export function Bookend({ x }: { x: number }) {
  return (
    <g className="k-il-cut">
      <path d={`M${x} 128V92h7v29h17v7z`} fill={il("dark")} />
    </g>
  );
}
