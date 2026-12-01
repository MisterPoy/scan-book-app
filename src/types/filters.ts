/** Filtres de la collection. */
export interface FilterState {
  /** Statuts simplifiés : a_lire, en_cours, lu, abandonne (« non_lu » compte comme « a_lire »). */
  readingStatus: string[];
  bookType: string[];
  genre: string[];
  yearRange: [number | null, number | null];
  pageRange: [number | null, number | null];
  authors: string[];
  /** null = tous, true = coups de cœur, false = les autres */
  favorites: boolean | null;
  /** Identifiants des bibliothèques sélectionnées */
  libraries: string[];
}

export const EMPTY_FILTERS: FilterState = {
  readingStatus: [],
  bookType: [],
  genre: [],
  yearRange: [null, null],
  pageRange: [null, null],
  authors: [],
  favorites: null,
  libraries: [],
};

/** Nombre de filtres actifs (pour le badge du bouton « Filtres »). */
export function activeFilterCount(filters: FilterState): number {
  return (
    filters.readingStatus.length +
    filters.bookType.length +
    filters.genre.length +
    filters.authors.length +
    filters.libraries.length +
    (filters.yearRange[0] !== null || filters.yearRange[1] !== null ? 1 : 0) +
    (filters.pageRange[0] !== null || filters.pageRange[1] !== null ? 1 : 0) +
    (filters.favorites !== null ? 1 : 0)
  );
}
