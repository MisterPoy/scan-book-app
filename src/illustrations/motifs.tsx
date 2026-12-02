import type { CSSProperties, ReactNode } from "react";
import { il, type IlColor } from "./palette";

/**
 * Motifs de fond (maquette docs/maquettes/phase9-fonds, 02/12/2026).
 * Réservés au fond : jamais les scènes des pages vides (scenes.tsx).
 * Repère 0 0 240 160, sol à y ≈ 150. Toujours affichés très estompés
 * (--il-motif-alpha), derrière le contenu, sans interaction.
 */

/** Livre debout simple, deux filets en haut (motifs vus de loin). */
function Book({ x, base, w, h, color }: { x: number; base: number; w: number; h: number; color: IlColor }) {
  const band = color === "cream" || color === "sand" ? "rgb(18 17 16 / 30%)" : "rgb(255 255 255 / 50%)";
  return (
    <>
      <rect x={x} y={base - h} width={w} height={h} rx={2.5} fill={il(color)} />
      <rect x={x + 3} y={base - h + 7} width={w - 6} height={2.2} fill={band} />
      <rect x={x + 3} y={base - h + 12} width={w - 6} height={2.2} fill={band} />
    </>
  );
}

/**
 * Cadre d'un motif de fond : décoratif, estompé, ignoré par les lecteurs
 * d'écran et la souris. `className` place et dimensionne le motif.
 */
export function BackgroundMotif({ children, className = "", style }: { children: ReactNode; className?: string; style?: CSSProperties }) {
  return (
    <svg
      viewBox="0 0 240 160"
      className={`pointer-events-none select-none ${className}`}
      style={{ opacity: "var(--il-motif-alpha)", ...style }}
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

/** Échelle de bibliothèque appuyée contre une étagère haute. */
export function MotifLadder() {
  const top: Array<[number, number, number, IlColor]> = [[18, 14, 40, "navy"], [34, 18, 48, "wine"], [54, 12, 36, "cream"], [68, 16, 44, "green"], [86, 14, 38, "ochre"], [102, 18, 50, "navy"]];
  const bottom: Array<[number, number, number, IlColor]> = [[18, 18, 52, "green"], [38, 14, 44, "ochre"], [54, 16, 56, "wine"], [72, 12, 40, "cream"], [86, 18, 50, "navy"]];
  return (
    <>
      <rect x={10} y={62} width={200} height={5} rx={2} fill={il("board")} />
      <rect x={10} y={145} width={200} height={5} rx={2} fill={il("board")} />
      {top.map(([x, w, h, color]) => <Book key={`h${x}`} x={x} base={62} w={w} h={h} color={color} />)}
      {bottom.map(([x, w, h, color]) => <Book key={`b${x}`} x={x} base={145} w={w} h={h} color={color} />)}
      <g transform="rotate(16 170 150)">
        <rect x={150} y={6} width={5} height={146} rx={2} fill={il("ochre")} />
        <rect x={182} y={6} width={5} height={146} rx={2} fill={il("ochre")} />
        {[24, 50, 76, 102, 128].map((y) => <rect key={y} x={150} y={y} width={37} height={4} rx={2} fill={il("ochre")} />)}
      </g>
    </>
  );
}

/** Fauteuil de lecture, plaid replié, petite table avec deux livres. */
export function MotifArmchair() {
  return (
    <>
      <rect x={40} y={40} width={108} height={78} rx={22} fill={il("wine")} />
      <rect x={44} y={92} width={100} height={34} rx={10} fill={il("wine")} />
      <rect x={26} y={70} width={30} height={62} rx={14} fill={il("wine")} />
      <rect x={132} y={70} width={30} height={62} rx={14} fill={il("wine")} />
      <rect x={40} y={132} width={7} height={18} rx={2} fill={il("dark")} />
      <rect x={141} y={132} width={7} height={18} rx={2} fill={il("dark")} />
      <path d="M78 46h40v58c-8 6-32 6-40 0z" fill={il("cream")} />
      <path d="M78 92c10 6 30 6 40 0v12c-10 6-30 6-40 0z" fill={il("sand")} />
      <rect x={180} y={94} width={46} height={6} rx={3} fill={il("ochre")} />
      <rect x={200} y={100} width={6} height={50} fill={il("ochre")} />
      <rect x={188} y={146} width={30} height={4} rx={2} fill={il("ochre")} />
      <rect x={184} y={84} width={38} height={10} rx={2} fill={il("navy")} />
      <rect x={188} y={76} width={32} height={8} rx={2} fill={il("cream")} />
    </>
  );
}

/** Tour de livres couchés, posés à plat, qui penche par décalage. */
export function MotifTower() {
  const books: Array<[IlColor, number, number, number, number]> = [
    ["navy", 60, 120, 12, 0], ["ochre", 66, 108, 11, 2], ["wine", 58, 112, 13, 4], ["cream", 70, 100, 10, 7],
    ["green", 64, 108, 12, 10], ["navy", 74, 96, 11, 14], ["sand", 70, 100, 10, 18], ["wine", 82, 88, 12, 23],
  ];
  let top = 150;
  return (
    <>
      {books.map(([color, x, w, h, shift], index) => {
        top -= h;
        return <rect key={index} x={x + shift} y={top} width={w} height={h} rx={2.5} fill={il(color)} />;
      })}
      <rect x={30} y={150} width={190} height={4} rx={2} fill={il("board")} />
    </>
  );
}

/** Livre ouvert posé à l'envers (en petite tente) et lunettes. */
export function MotifTent() {
  return (
    <>
      <path d="M40 146L112 70l72 76z" fill={il("green")} />
      <path d="M52 146L112 82l60 64z" fill={il("cream")} />
      <path d="M60 146L112 92l52 54z" fill={il("green")} />
      <circle cx={188} cy={136} r={11} fill="none" stroke={il("dark")} strokeWidth={4} />
      <circle cx={216} cy={136} r={11} fill="none" stroke={il("dark")} strokeWidth={4} />
      <path d="M199 134q3-4 6 0" fill="none" stroke={il("dark")} strokeWidth={4} />
      <rect x={20} y={148} width={210} height={4} rx={2} fill={il("board")} />
    </>
  );
}

/** Fenêtre, rideau, livres posés sur le rebord. */
export function MotifWindow() {
  return (
    <>
      <rect x={40} y={8} width={150} height={112} rx={4} fill={il("sand")} />
      {[[50, 18], [118, 18], [50, 68], [118, 68]].map(([x, y]) => <rect key={`${x}-${y}`} x={x} y={y} width={62} height={44} fill={il("cream")} />)}
      <path d="M26 4h30c-4 40 4 86 14 120H26z" fill={il("green")} />
      <rect x={30} y={120} width={180} height={7} rx={2} fill={il("board")} />
      <Book x={100} base={120} w={14} h={40} color="wine" />
      <Book x={116} base={120} w={12} h={34} color="navy" />
      <g transform="rotate(14 130 120)">
        <Book x={130} base={120} w={13} h={38} color="ochre" />
      </g>
    </>
  );
}

/** Machine à écrire, feuille engagée. */
export function MotifTypewriter() {
  return (
    <>
      <rect x={82} y={26} width={76} height={58} rx={2} fill={il("cream")} />
      {[40, 50, 60].map((y) => <rect key={y} x={92} y={y} width={56} height={3} rx={1.5} fill={il("sand")} />)}
      <rect x={52} y={76} width={136} height={16} rx={6} fill={il("ochre")} />
      <path d="M40 150L58 90H182L200 150z" fill={il("navy")} />
      {[108, 121, 134].map((y, row) =>
        [0, 1, 2, 3, 4, 5, 6, 7].map((i) => <circle key={`${row}-${i}`} cx={72 + row * 4 + i * 13} cy={y} r={4.2} fill={il("cream")} />),
      )}
    </>
  );
}

/** Chariot de bibliothèque chargé, sur roulettes. */
export function MotifCart() {
  const top: Array<[number, number, number, IlColor]> = [[36, 14, 34, "wine"], [52, 12, 40, "cream"], [66, 16, 30, "green"]];
  const bottom: Array<[number, number, number, IlColor]> = [[40, 16, 38, "ochre"], [58, 14, 44, "navy"], [74, 18, 34, "wine"], [94, 12, 40, "sand"], [108, 16, 36, "green"]];
  return (
    <>
      <rect x={22} y={40} width={6} height={96} rx={3} fill={il("dark")} />
      <rect x={12} y={36} width={22} height={6} rx={3} fill={il("dark")} />
      <rect x={28} y={78} width={184} height={6} rx={2} fill={il("ochre")} />
      <rect x={28} y={126} width={184} height={8} rx={2} fill={il("ochre")} />
      <rect x={206} y={78} width={6} height={56} fill={il("ochre")} />
      {top.map(([x, w, h, color]) => <Book key={`h${x}`} x={x} base={78} w={w} h={h} color={color} />)}
      <g transform="rotate(18 84 78)">
        <Book x={84} base={78} w={13} h={36} color="navy" />
      </g>
      {bottom.map(([x, w, h, color]) => <Book key={`b${x}`} x={x} base={126} w={w} h={h} color={color} />)}
      <circle cx={48} cy={146} r={7} fill={il("dark")} />
      <circle cx={190} cy={146} r={7} fill={il("dark")} />
    </>
  );
}

/** Boîte de bouquiniste des quais, couvercle ouvert. */
export function MotifStall() {
  const books: Array<[number, number, number, IlColor]> = [[56, 14, 36, "cream"], [72, 18, 30, "wine"], [92, 12, 34, "ochre"], [106, 16, 28, "navy"], [124, 14, 36, "sand"]];
  return (
    <>
      <path d="M30 98L52 30H214L196 98z" fill={il("green")} opacity={0.75} />
      {books.map(([x, w, h, color]) => <Book key={x} x={x} base={100} w={w} h={h} color={color} />)}
      <g transform="rotate(-14 140 100)">
        <Book x={140} base={100} w={16} h={32} color="green" />
      </g>
      <rect x={30} y={96} width={166} height={50} rx={3} fill={il("green")} />
      <rect x={40} y={146} width={146} height={6} fill={il("dark")} />
    </>
  );
}

/** Sac en toile d'où dépassent des livres. */
export function MotifTote() {
  return (
    <>
      <path d="M88 88C88 30 152 30 152 88" fill="none" stroke={il("ochre")} strokeWidth={7} strokeLinecap="round" />
      <g transform="rotate(-8 100 90)">
        <Book x={86} base={92} w={16} h={46} color="wine" />
      </g>
      <Book x={106} base={90} w={14} h={40} color="navy" />
      <g transform="rotate(10 130 90)">
        <Book x={124} base={92} w={18} h={44} color="green" />
      </g>
      <path d="M64 82H176L186 150H54z" fill={il("cream")} />
      <rect x={64} y={112} width={112} height={6} fill={il("sand")} />
    </>
  );
}
