import type { BookType, ReadingStatus } from "../components/BookMetadata";
import { simplifyStatus } from "./readingStatus";

/** Champs d'un livre, en texte tels que saisis (convertis à l'enregistrement). */
export interface BookFormValues {
  title: string;
  authors: string;
  publisher: string;
  publishedDate: string;
  pageCount: string;
  description: string;
  series: string;
  volume: string;
  customCoverUrl: string;
  readingStatus: ReadingStatus;
  bookType: BookType;
  genre: string;
  tags: string;
  personalNote: string;
  libraries: string[];
}

export const EMPTY_BOOK_FORM: BookFormValues = {
  title: "",
  authors: "",
  publisher: "",
  publishedDate: "",
  pageCount: "",
  description: "",
  series: "",
  volume: "",
  customCoverUrl: "",
  readingStatus: "a_lire",
  bookType: "physique",
  genre: "",
  tags: "",
  personalNote: "",
  libraries: [],
};


/** Champs enregistrés d'un livre (collection Firestore). */
export interface BookFormFields {
  title: string;
  authors: string[];
  publisher?: string;
  publishedDate?: string;
  pageCount?: number;
  description?: string;
  series?: string;
  volume?: string;
  customCoverUrl?: string;
  readingStatus: ReadingStatus;
  bookType: BookType;
  genre?: string;
  tags?: string[];
  personalNote?: string;
  libraries?: string[];
}

const list = (text: string) =>
  text
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

/** Saisie → champs enregistrés (vides retirés, nombres convertis). */
export function formToFields(values: BookFormValues): BookFormFields {
  return {
    title: values.title.trim(),
    authors: list(values.authors),
    publisher: values.publisher.trim() || undefined,
    publishedDate: values.publishedDate.trim() || undefined,
    pageCount: values.pageCount.trim() ? Number.parseInt(values.pageCount, 10) : undefined,
    description: values.description.trim() || undefined,
    series: values.series.trim() || undefined,
    volume: values.volume.trim() || undefined,
    customCoverUrl: values.customCoverUrl || undefined,
    readingStatus: values.readingStatus,
    bookType: values.bookType,
    genre: values.genre.trim() || undefined,
    tags: values.tags.trim() ? list(values.tags) : undefined,
    personalNote: values.personalNote.trim() || undefined,
    libraries: values.libraries.length ? values.libraries : undefined,
  };
}

/** Livre enregistré → saisie modifiable. */
export function fieldsToForm(book: Partial<BookFormFields> & { notes?: string; isRead?: boolean }): BookFormValues {
  return {
    title: book.title ?? "",
    authors: book.authors?.join(", ") ?? "",
    publisher: book.publisher ?? "",
    publishedDate: book.publishedDate ?? "",
    pageCount: book.pageCount ? String(book.pageCount) : "",
    description: book.description ?? "",
    series: book.series ?? "",
    volume: book.volume ?? "",
    customCoverUrl: book.customCoverUrl ?? "",
    // Anciennes fiches : « Non lu », ou « lu » noté seulement par isRead.
    readingStatus: simplifyStatus(book.readingStatus, book.isRead),
    bookType: book.bookType ?? "physique",
    genre: book.genre ?? "",
    tags: book.tags?.join(", ") ?? "",
    personalNote: book.personalNote ?? book.notes ?? "",
    libraries: book.libraries ?? [],
  };
}
