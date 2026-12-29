import { useMemo } from 'react';
import type { FilterState } from '../types/filters';
import { sameGenre } from '../utils/genreOptions';
import { simplifyStatus } from '../utils/readingStatus';
import { yearOf } from '../utils/searchQuery';

export interface CollectionBook {
  isbn: string;
  title: string;
  authors: string[];
  addedAt: string;
  isRead: boolean;
  customCoverUrl?: string;
  publisher?: string;
  publishedDate?: string;
  description?: string;
  pageCount?: number;
  isManualEntry?: boolean;
  readingStatus?: 'lu' | 'non_lu' | 'a_lire' | 'en_cours' | 'abandonne';
  bookType?: 'physique' | 'numerique' | 'audio';
  genre?: string;
  tags?: string[];
  libraries?: string[];
  isFavorite?: boolean;
}

type Range = [number | null, number | null];

/** « de 2020 à 1990 » se lit comme « de 1990 à 2020 ». */
function inRange(value: number | undefined, [from, to]: Range): boolean {
  if (from === null && to === null) return true;
  if (!value) return false; // Donnée inconnue : exclue dès qu'une borne est posée.
  const [low, high] = from !== null && to !== null && from > to ? [to, from] : [from, to];
  return (low === null || value >= low) && (high === null || value <= high);
}

/** Livres qui correspondent aux filtres (fonction pure, utilisable hors du hook). */
export function filterBooks<T extends CollectionBook>(books: T[], filters: FilterState): T[] {
    return books.filter(book => {
      // Filtre statut de lecture (avec fallback sur isRead pour rétrocompatibilité)
      if (filters.readingStatus.length > 0) {
        // Statuts simplifiés : « Non lu » est lu comme « À lire », des deux côtés.
        const bookStatus = simplifyStatus(book.readingStatus, book.isRead);
        const wanted = filters.readingStatus.map((status) => simplifyStatus(status as CollectionBook['readingStatus']));
        if (!wanted.includes(bookStatus)) {
          return false;
        }
      }

      // Filtre type de livre (avec fallback par défaut)
      if (filters.bookType.length > 0) {
        const bookType = book.bookType || 'physique'; // Par défaut physique
        if (!filters.bookType.includes(bookType)) {
          return false;
        }
      }

      // Filtre genre
      if (filters.genre.length > 0) {
        const genre = book.genre;
        if (!genre || !filters.genre.some((wanted) => sameGenre(wanted, genre))) {
          return false;
        }
      }

      // Année de publication : lue où qu'elle soit (« 2012-05 », « March 3, 1998 », « DL 2009 »).
      if (!inRange(Number(yearOf(book.publishedDate)) || undefined, filters.yearRange)) return false;

      // Nombre de pages
      if (!inRange(book.pageCount, filters.pageRange)) return false;

      // Filtre par auteurs
      if (filters.authors.length > 0) {
        const bookAuthors = book.authors || [];
        const hasMatchingAuthor = filters.authors.some(filterAuthor => 
          bookAuthors.some(bookAuthor => 
            bookAuthor.toLowerCase().includes(filterAuthor.toLowerCase())
          )
        );
        if (!hasMatchingAuthor) return false;
      }

      // Filtre favoris
      if (filters.favorites !== null) {
        const isFavorite = book.isFavorite || false;
        if (filters.favorites !== isFavorite) return false;
      }

      // Filtre par bibliothèques
      if (filters.libraries.length > 0) {
        const bookLibraries = book.libraries || [];
        const hasMatchingLibrary = filters.libraries.some(filterId => 
          bookLibraries.includes(filterId)
        );
        if (!hasMatchingLibrary) return false;
      }

      return true;
    });
}

export function useBookFilters(books: CollectionBook[], filters: FilterState) {
  const filteredBooks = useMemo(() => filterBooks(books, filters), [books, filters]);

  const availableGenres = useMemo(() => {
    // « Fantasy » et « fantasy » ne font qu'un genre, rangé à sa place malgré les accents.
    const genres: string[] = [];
    books.forEach(({ genre }) => {
      const name = genre?.trim();
      if (name && !genres.some((known) => sameGenre(known, name))) genres.push(name);
    });
    return genres.sort((a, b) => a.localeCompare(b, "fr"));
  }, [books]);

  const statistics = useMemo(() => {
    const stats = {
      total: books.length,
      filtered: filteredBooks.length,
      byStatus: {
        lu: books.filter(b => b.readingStatus === 'lu').length,
        a_lire: books.filter(b => b.readingStatus === 'a_lire').length,
        en_cours: books.filter(b => b.readingStatus === 'en_cours').length,
        abandonne: books.filter(b => b.readingStatus === 'abandonne').length,
      },
      byType: {
        physique: books.filter(b => b.bookType === 'physique').length,
        numerique: books.filter(b => b.bookType === 'numerique').length,
        audio: books.filter(b => b.bookType === 'audio').length,
      }
    };
    return stats;
  }, [books, filteredBooks]);

  return {
    filteredBooks,
    availableGenres,
    statistics
  };
}