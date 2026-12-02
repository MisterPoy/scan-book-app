/** Couleurs accordées à l'identité (les anciennes couleurs restent affichées telles quelles). */
export const LIBRARY_COLORS = ["#121110", "#c2331a", "#1f3a33", "#1e2b45", "#b8862d", "#5a2330", "#3d5a2a", "#2f4f5f", "#8a4b2f", "#69645b"];

/** Pictogrammes proposés pour une bibliothèque. */
export const LIBRARY_ICONS = ["BK", "BO", "NB", "ST", "HT", "BM", "TG", "RK", "DM", "PL", "PN", "MH", "GM", "UM", "SP", "GC"];

/** Couleur d'une nouvelle bibliothèque : la première pas encore prise. */
export function nextLibraryColor(usedColors: Array<string | undefined>): string {
  return LIBRARY_COLORS.find((color) => !usedColors.includes(color)) ?? LIBRARY_COLORS[usedColors.length % LIBRARY_COLORS.length];
}
