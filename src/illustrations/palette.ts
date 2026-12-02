/**
 * Palette des illustrations : les couleurs des couvertures composées et de
 * l'étagère. Valeurs claires et sombres dans design-tokens.css (--il-*).
 */
export type IlColor = "dark" | "cream" | "sand" | "green" | "navy" | "ochre" | "wine" | "board";

/** Couleur d'illustration, adaptée au thème. */
export const il = (color: IlColor) => `var(--il-${color})`;
