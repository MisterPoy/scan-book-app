import type { ComponentType } from "react";
import {
  BackgroundMotif,
  MotifArmchair,
  MotifCart,
  MotifLadder,
  MotifStall,
  MotifTent,
  MotifTote,
  MotifTower,
  MotifTypewriter,
  MotifWindow,
} from "./motifs";

const BY_ID: Record<string, ComponentType> = {
  armchair: MotifArmchair,
  ladder: MotifLadder,
  tower: MotifTower,
  tote: MotifTote,
  cart: MotifCart,
  stall: MotifStall,
  tent: MotifTent,
  typewriter: MotifTypewriter,
  window: MotifWindow,
};

interface PageBackdropProps {
  /** Identifiant du motif (voir catalog.ts). */
  motif: "armchair" | "ladder" | "tower" | "tote" | "cart" | "stall" | "tent" | "typewriter" | "window";
  /** Côté de l'écran où il se pose. */
  side?: "left" | "right";
  /** Plus discret encore (fiche d'un livre, par exemple). */
  subtle?: boolean;
  /** Largeur du contenu de la page, en rem : la marge libre se calcule à partir d'elle. */
  contentRem?: number;
}

/**
 * Décor de fond d'une page (habillage validé le 02/12/2026, maquette phase9).
 * Téléphone d'abord : le motif se pose en bas, au-dessus de la barre
 * d'onglets, à moitié hors cadre. Sur grand écran, il se range dans la marge
 * vide à côté du contenu et disparaît si la marge est trop étroite : il ne
 * passe jamais derrière le texte. Fixe, décoratif, sans interaction.
 * Le parent doit créer un contexte d'empilement (classe `isolate`).
 */
export default function PageBackdrop({ motif, side = "right", subtle = false, contentRem = 72 }: PageBackdropProps) {
  const Motif = BY_ID[motif];
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden print:hidden">
      <BackgroundMotif
        className={`absolute bottom-[calc(64px+env(safe-area-inset-bottom))] w-[min(76vw,340px)] md:bottom-0 lg:top-1/2 lg:bottom-auto lg:w-[clamp(0px,calc((100vw-var(--k-content))/2-24px),420px)] lg:-translate-y-1/2 ${
          side === "right" ? "-right-5 lg:right-3" : "-left-5 lg:left-3"
        }`}
        style={{
          ["--k-content" as string]: `${contentRem}rem`,
          ...(subtle ? { opacity: "calc(var(--il-motif-alpha) * 0.6)" } : {}),
        }}
      >
        <Motif />
      </BackgroundMotif>
    </div>
  );
}
