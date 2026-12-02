import type { ComponentType, CSSProperties } from "react";
import {
  BackgroundMotif,
  MotifArmchair,
  MotifCart,
  MotifStall,
  MotifTent,
  MotifTote,
  MotifTower,
} from "./motifs";

/**
 * Où se pose le dessin de chaque page (maquette docs/maquettes/phase10-fonds,
 * validée le 02/12/2026) : dans la zone vide de la page, qui change d'une
 * page à l'autre, jamais derrière la recherche, les filtres ni les boutons.
 *
 * Téléphone : positions en unités `u` (1 % de la largeur, plafonné pour les
 * tablettes), relevées sur un écran de 300 de large. Le dessin est bien plus
 * grand que l'écran : on n'en voit qu'un morceau qui dépasse d'un bord.
 * Grand écran : il se range dans la marge vide, du côté et à la hauteur
 * indiqués, et disparaît si la marge est trop étroite.
 */
const PLACEMENTS = {
  /** Accueil : fauteuil en bas à gauche, sous les derniers ajouts. */
  accueil: { Motif: MotifArmchair, phone: { left: -53.3, bottom: -44, width: 186.7 }, side: "left", level: "bottom", content: 42 },
  /** Collection : tour de livres en haut à droite, à côté du titre. */
  collection: { Motif: MotifTower, phone: { right: -63.7, top: -37.3, width: 128 }, side: "right", level: "top", content: 72 },
  /** Vue Séries : chariot qui sort du bord droit, derrière la fin des lignes. */
  series: { Motif: MotifCart, phone: { right: -93.3, top: 57.3, width: 144 }, side: "right", level: "center", content: 72 },
  /** Envies : sac en toile qui sort du bord droit. */
  envies: { Motif: MotifTote, phone: { right: -58, top: 10.7, width: 128 }, side: "right", level: "center", content: 64 },
  /** Résultats de recherche : boîte de bouquiniste, bord droit, mi-hauteur. */
  recherche: { Motif: MotifStall, phone: { right: -86, top: 72.7, width: 144 }, side: "left", level: "center", content: 42 },
  /** Fiche d'un livre : livre ouvert retourné, en haut à gauche, derrière la couverture. */
  fiche: { Motif: MotifTent, phone: { left: -39.7, top: -16.7, width: 128 }, side: "left", level: "top", content: 56, alpha: 0.85 },
} satisfies Record<string, Placement>;

interface Placement {
  Motif: ComponentType;
  phone: { left?: number; right?: number; top?: number; bottom?: number; width: number };
  side: "left" | "right";
  level: "top" | "center" | "bottom";
  /** Largeur du contenu de la page, en rem : la marge libre se calcule à partir d'elle. */
  content: number;
  alpha?: number;
}

export type BackdropPage = keyof typeof PLACEMENTS;

const SIDE = { left: "lg:left-3 lg:right-auto", right: "lg:left-auto lg:right-3" } as const;
const LEVEL = {
  top: "lg:top-[14vh] lg:bottom-auto",
  center: "lg:top-1/2 lg:bottom-auto lg:-translate-y-1/2",
  bottom: "lg:top-auto lg:bottom-4",
} as const;

/** Décor de fond d'une page. Le parent doit créer un contexte d'empilement (`isolate`). */
export default function PageBackdrop({ page }: { page: BackdropPage }) {
  const placement: Placement = PLACEMENTS[page];
  const { Motif, phone } = placement;
  const unit = (value: number | undefined) => (value === undefined ? "auto" : `calc(${value} * var(--bd-u))`);
  const style = {
    "--bd-u": "min(1vw, 4.4px)",
    "--bd-l": unit(phone.left),
    "--bd-r": unit(phone.right),
    "--bd-t": unit(phone.top),
    "--bd-b": unit(phone.bottom),
    "--bd-w": unit(phone.width),
    "--k-content": `${placement.content}rem`,
    ...(placement.alpha ? { opacity: `calc(var(--il-motif-alpha) * ${placement.alpha})` } : {}),
  } as CSSProperties;
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden print:hidden">
      <BackgroundMotif
        className={`absolute top-[var(--bd-t)] right-[var(--bd-r)] bottom-[var(--bd-b)] left-[var(--bd-l)] w-[var(--bd-w)] max-w-none lg:w-[clamp(0px,calc((100vw-var(--k-content))/2-24px),420px)] ${SIDE[placement.side]} ${LEVEL[placement.level]}`}
        style={style}
      >
        <Motif />
      </BackgroundMotif>
    </div>
  );
}
