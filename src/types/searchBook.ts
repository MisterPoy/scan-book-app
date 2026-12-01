import type { BookType, ReadingStatus } from "../components/BookMetadata";

/** Livre trouvé dans les catalogues (recherche, scan), avant ou après l'ajout. */
export interface SearchBook {
  isbn?: string;
  title: string;
  authors?: string[];
  publisher?: string;
  publishedDate?: string;
  description?: string;
  pageCount?: number;
  imageLinks?: {
    thumbnail?: string;
  };
  coverUrls?: string[];
  customCoverUrl?: string;
  genre?: string;
  tags?: string[];
  categories?: string[];
  source?: string;
  metadataSources?: string[];
  coverSource?: string;
  coverRetrievedAt?: string;
  language?: string;
  series?: string;
  volume?: string;
  collection?: string;
  readingStatus?: ReadingStatus;
  bookType?: BookType;
}
