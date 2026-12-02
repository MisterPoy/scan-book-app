import type { CollectionSort } from "../../utils/collectionView";

/** Affichage de la collection gardé sur l'appareil (tri et vue). */
export const PREFS_KEY = "kodeks-collection-affichage";

export type ViewMode = "grid" | "list" | "series";

export interface CollectionPrefs {
  sort: CollectionSort;
  view: ViewMode;
}

export function readPrefs(): CollectionPrefs {
  try {
    const saved = JSON.parse(localStorage.getItem(PREFS_KEY) ?? "{}") as Partial<CollectionPrefs>;
    return { sort: saved.sort ?? "recent", view: saved.view ?? "grid" };
  } catch {
    return { sort: "recent", view: "grid" };
  }
}

export function savePrefs(prefs: CollectionPrefs) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Préférence non gardée : sans gravité.
  }
}

/** Avant d'ouvrir une série : grille triée par tome. */
export function preferSeriesView() {
  savePrefs({ sort: "series", view: "grid" });
}
