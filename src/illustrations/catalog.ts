import type { ComponentType } from "react";
import {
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
import {
  SceneEmptyCollection,
  SceneEmptyWishlist,
  SceneError,
  SceneNoResults,
  SceneNoSeries,
  SceneOffline,
  SceneWelcome,
} from "./scenes";

export interface IllustrationEntry {
  id: string;
  label: string;
  /** Où l'utiliser (prévu ; l'intégration se décide écran par écran). */
  use: string;
  Component: ComponentType;
}

/** Scènes des pages vides : une par situation, jamais réutilisées en fond. */
export const SCENES: IllustrationEntry[] = [
  { id: "empty-collection", label: "Étagère à remplir", use: "Collection vide", Component: SceneEmptyCollection },
  { id: "empty-wishlist", label: "Pile de livres et tasse", use: "Liste d'envies vide", Component: SceneEmptyWishlist },
  { id: "no-series", label: "Tome 2 manquant", use: "Aucune série", Component: SceneNoSeries },
  { id: "no-results", label: "Livre ouvert et loupe", use: "Aucun résultat de recherche", Component: SceneNoResults },
  { id: "offline", label: "Lampe éteinte", use: "Hors ligne", Component: SceneOffline },
  { id: "error", label: "Livre tombé", use: "Erreur", Component: SceneError },
  { id: "welcome", label: "Étagère à moitié remplie", use: "Bienvenue (premier lancement)", Component: SceneWelcome },
];

/** Motifs de fond : un par page, très estompés (proposition de la maquette phase9). */
export const MOTIFS: IllustrationEntry[] = [
  { id: "armchair", label: "Fauteuil de lecture", use: "Accueil", Component: MotifArmchair },
  { id: "ladder", label: "Échelle de bibliothèque", use: "Collection", Component: MotifLadder },
  { id: "tower", label: "Tour de livres", use: "Séries", Component: MotifTower },
  { id: "tote", label: "Sac en toile", use: "Liste d'envies", Component: MotifTote },
  { id: "cart", label: "Chariot de bibliothèque", use: "Bibliothèques", Component: MotifCart },
  { id: "stall", label: "Boîte de bouquiniste", use: "Recherche", Component: MotifStall },
  { id: "tent", label: "Livre retourné et lunettes", use: "Fiche d'un livre (très discret)", Component: MotifTent },
  { id: "typewriter", label: "Machine à écrire", use: "Connexion", Component: MotifTypewriter },
  { id: "window", label: "Fenêtre et rebord", use: "Réglages", Component: MotifWindow },
];
