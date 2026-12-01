import { collection, deleteDoc, doc, getDoc, getDocs, setDoc } from "firebase/firestore";
import { db } from "../firebase";

/**
 * Liste d'envies : privée dans users/{uid}/wishlist/{isbn}. Le partage crée
 * une copie publique en lecture seule dans sharedWishlists/{jeton}, que son
 * propriétaire peut mettre à jour ou retirer (règle dans firestore.rules).
 */
export interface WishBook {
  isbn: string;
  title: string;
  authors: string[];
  publisher?: string;
  publishedDate?: string;
  series?: string;
  volume?: string;
  /** Adresse d'image seulement (pas d'image intégrée : la copie publique doit rester légère). */
  coverUrl?: string;
  addedAt: string;
}

export interface SharedWishlist {
  ownerUid: string;
  ownerName: string;
  books: WishBook[];
  updatedAt: string;
}

const SETTINGS_DOC = "wishlist";

function clean<T extends Record<string, unknown>>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined && item !== "")) as T;
}

export function toWishBook(book: {
  isbn?: string;
  title: string;
  authors?: string[];
  publisher?: string;
  publishedDate?: string;
  series?: string;
  volume?: string;
  imageLinks?: { thumbnail?: string };
  customCoverUrl?: string;
}): WishBook | null {
  if (!book.isbn) return null;
  const cover = book.imageLinks?.thumbnail ?? book.customCoverUrl;
  return clean({
    isbn: book.isbn,
    title: book.title,
    authors: book.authors ?? [],
    publisher: book.publisher,
    publishedDate: book.publishedDate,
    series: book.series,
    volume: book.volume,
    coverUrl: cover && /^https:\/\//.test(cover) ? cover : undefined,
    addedAt: new Date().toISOString(),
  });
}

export async function listWishlist(uid: string): Promise<WishBook[]> {
  const snapshot = await getDocs(collection(db, `users/${uid}/wishlist`));
  return snapshot.docs
    .map((item) => item.data() as WishBook)
    .sort((a, b) => b.addedAt.localeCompare(a.addedAt));
}

export async function addWish(uid: string, book: WishBook): Promise<void> {
  await setDoc(doc(db, `users/${uid}/wishlist`, book.isbn), book);
}

export async function removeWish(uid: string, isbn: string): Promise<void> {
  await deleteDoc(doc(db, `users/${uid}/wishlist`, isbn));
}

/** Jeton de partage actuel, ou null si la liste n'est pas partagée. */
export async function getShareToken(uid: string): Promise<string | null> {
  const settings = await getDoc(doc(db, `users/${uid}/settings`, SETTINGS_DOC));
  return (settings.data()?.shareToken as string | undefined) ?? null;
}

function newToken(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(36).padStart(2, "0")).join("").slice(0, 20);
}

/** Crée ou met à jour la copie publique ; renvoie le jeton du lien. */
export async function publishWishlist(uid: string, ownerName: string, books: WishBook[]): Promise<string> {
  const token = (await getShareToken(uid)) ?? newToken();
  const shared: SharedWishlist = {
    ownerUid: uid,
    ownerName: ownerName.trim() || "Un lecteur",
    books: books.map(({ addedAt, ...book }) => ({ ...book, addedAt })),
    updatedAt: new Date().toISOString(),
  };
  await setDoc(doc(db, "sharedWishlists", token), shared);
  await setDoc(doc(db, `users/${uid}/settings`, SETTINGS_DOC), { shareToken: token }, { merge: true });
  return token;
}

/** Retire le lien public : la liste redevient privée. */
export async function unpublishWishlist(uid: string): Promise<void> {
  const token = await getShareToken(uid);
  if (token) await deleteDoc(doc(db, "sharedWishlists", token));
  await setDoc(doc(db, `users/${uid}/settings`, SETTINGS_DOC), { shareToken: null }, { merge: true });
}

export async function readSharedWishlist(token: string): Promise<SharedWishlist | null> {
  const snapshot = await getDoc(doc(db, "sharedWishlists", token));
  return snapshot.exists() ? (snapshot.data() as SharedWishlist) : null;
}

export function shareUrl(token: string): string {
  return `${window.location.origin}/envies/partage/${token}`;
}
