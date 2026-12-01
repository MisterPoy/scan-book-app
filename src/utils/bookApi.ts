import type { BookMetadata, ScannedBook } from '../types/bulkAdd';
import type { Firestore } from 'firebase/firestore';
import {
  RATE_LIMITED_SHORT_MESSAGE,
  isCatalogRateLimited,
  searchCatalog,
} from '../services/catalogApi';

/**
 * Récupère les métadonnées d'un livre via son ISBN
 * Utilise le moteur de catalogue commun (BnF, Google Books et Open Library).
 */
export async function fetchBookMetadata(isbn: string): Promise<BookMetadata | null> {
  try {
    const result = await searchCatalog({ mode: "isbn", isbn });
    const book = result.books.find((candidate) => candidate.isbn === isbn) || result.books[0];
    if (!book) return null;
    return {
      title: book.title,
      authors: book.authors,
      publisher: book.publisher,
      publishedDate: book.publishedDate,
      description: book.description,
      pageCount: book.pageCount,
      thumbnail: book.thumbnail,
      categories: book.categories,
      sources: book.sources,
      coverSource: book.coverSource,
      coverRetrievedAt: book.coverRetrievedAt,
      language: book.language,
      series: book.series,
      volume: book.volume,
      collection: book.collection,
    };
  } catch (error) {
    // La limite d'usage doit être expliquée à l'utilisateur, pas confondue
    // avec un livre introuvable : l'appelant affiche le message adapté.
    if (isCatalogRateLimited(error)) throw error;
    console.error(`Erreur fetch métadonnées ISBN ${isbn}:`, error);
    return null;
  }
}

/**
 * Récupère les métadonnées de plusieurs ISBNs en parallèle
 * Retourne un tableau de ScannedBook avec les métadonnées chargées
 */
export async function fetchMultipleBooks(isbns: string[]): Promise<ScannedBook[]> {
  const promises = isbns.map(async (isbn): Promise<ScannedBook> => {
    try {
      const metadata = await fetchBookMetadata(isbn);

      if (metadata) {
        return {
          isbn,
          title: metadata.title,
          authors: metadata.authors,
          thumbnail: metadata.thumbnail,
          publisher: metadata.publisher,
          publishedDate: metadata.publishedDate,
          description: metadata.description,
          pageCount: metadata.pageCount,
          categories: metadata.categories,
          isLoading: false,
        };
      } else {
        return {
          isbn,
          isLoading: false,
          error: 'Livre introuvable',
        };
      }
    } catch (error) {
      return {
        isbn,
        isLoading: false,
        error: isCatalogRateLimited(error) ? RATE_LIMITED_SHORT_MESSAGE : 'Erreur de chargement',
      };
    }
  });

  return Promise.all(promises);
}

/**
 * Génère une URL de couverture depuis OpenLibrary
 */
export function getOpenLibraryCoverUrl(isbn: string, size: 'S' | 'M' | 'L' = 'M'): string {
  return `https://covers.openlibrary.org/b/isbn/${isbn}-${size}.jpg`;
}

/**
 * Ajoute plusieurs livres à la collection Firestore en une seule transaction batch
 * Vérifie les doublons, fetch les métadonnées, et retourne un rapport détaillé
 */
export async function bulkAddBooks(
  isbns: string[],
  userId: string,
  db: Firestore,
  existingBooks: Array<{ isbn: string }>, // Livres déjà dans la collection
  personalNotes?: Record<string, string>,
  selectedLibraries?: string[]
): Promise<import('../types/bulkAdd').BulkAddResponse> {
  const { collection, doc, writeBatch } = await import('firebase/firestore');

  const added: Array<{ isbn: string; title: string }> = [];
  const duplicates: string[] = [];
  const errors: Array<{ isbn: string; error: string }> = [];

  // Créer un batch pour les écritures
  let batch = writeBatch(db);
  let batchCount = 0;

  // Traiter chaque ISBN
  for (const isbn of isbns) {
    try {
      // Vérifier si déjà dans la collection
      const isAlreadyInCollection = existingBooks.some(book => book.isbn === isbn);

      if (isAlreadyInCollection) {
        duplicates.push(isbn);
        continue;
      }

      // Récupérer les métadonnées
      const metadata = await fetchBookMetadata(isbn);

      if (!metadata) {
        errors.push({ isbn, error: 'Métadonnées introuvables' });
        continue;
      }

      // Préparer le document à ajouter (sans valeurs undefined)
      const bookData: Record<string, unknown> = {
        isbn,
        title: metadata.title,
        addedAt: new Date().toISOString(),
        isRead: false,
        readingStatus: 'non_lu',
        bookType: 'physique',
        isManualEntry: false,
      };

      // Ajouter uniquement les champs définis pour éviter les erreurs Firebase
      if (metadata.authors && metadata.authors.length > 0) bookData.authors = metadata.authors;
      if (metadata.publisher) bookData.publisher = metadata.publisher;
      if (metadata.publishedDate) bookData.publishedDate = metadata.publishedDate;
      if (metadata.description) bookData.description = metadata.description;
      if (metadata.pageCount) bookData.pageCount = metadata.pageCount;
      if (metadata.categories && metadata.categories.length > 0) {
        bookData.categories = metadata.categories;
      }
      if (metadata.thumbnail) bookData.customCoverUrl = metadata.thumbnail;
      if (metadata.sources?.length) bookData.metadataSources = metadata.sources;
      if (metadata.coverSource) bookData.coverSource = metadata.coverSource;
      if (metadata.coverRetrievedAt) bookData.coverRetrievedAt = metadata.coverRetrievedAt;
      if (personalNotes?.[isbn]) bookData.notes = personalNotes[isbn];
      if (selectedLibraries && selectedLibraries.length > 0) bookData.libraries = selectedLibraries;

      // Ajouter au batch
      const bookRef = doc(collection(db, `users/${userId}/collection`), isbn);
      batch.set(bookRef, bookData);
      batchCount++;

      added.push({ isbn, title: metadata.title });

      // Firebase batch limit est 500 opérations, commiter si on approche
      if (batchCount >= 450) {
        await batch.commit();
        // Créer un nouveau batch pour les opérations suivantes
        batch = writeBatch(db);
        batchCount = 0;
      }
    } catch (error) {
      console.error(`Erreur lors du traitement de l'ISBN ${isbn}:`, error);
      errors.push({
        isbn,
        error: isCatalogRateLimited(error) ? RATE_LIMITED_SHORT_MESSAGE : 'Erreur de traitement',
      });
    }
  }

  // Commiter les opérations restantes
  if (batchCount > 0) {
    try {
      await batch.commit();
    } catch (error) {
      console.error('Erreur lors du commit batch:', error);
      throw new Error('Erreur lors de l\'ajout des livres');
    }
  }

  return {
    added,
    duplicates,
    errors,
  };
}
