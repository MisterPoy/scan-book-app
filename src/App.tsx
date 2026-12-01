import {
  useEffect,
  useState,
  lazy,
  Suspense,
  useRef,
  useMemo,
  useCallback,
  type RefObject,
} from "react";
import {
  X,
  Books,
  PencilSimple,
  Trash,
  Warning,
  Tag,
} from "phosphor-react";

const ISBNScanner = lazy(() => import("./components/ISBNScanner"));
const AnnouncementManager = lazy(
  () => import("./components/AnnouncementManager"),
);
const UserManagement = lazy(() =>
  import("./components/UserManagement").then((module) => ({
    default: module.UserManagement,
  })),
);
const ShelfImportModal = lazy(() => import("./components/ShelfImportModal"));
import PostScanConfirm from "./components/PostScanConfirm";
import EditBookModal from "./components/EditBookModal";
import type { FilterState } from "./types/filters";
import LibraryManager from "./components/LibraryManager";
import LibrarySelector from "./components/LibrarySelector";
import AnnouncementDisplay from "./components/AnnouncementDisplay";
import PWAInstallPrompt from "./components/PWAInstallPrompt";
import BulkAddConfirmModal from "./components/BulkAddConfirmModal";
import ScrollToTop from "./components/ScrollToTop";
import Toast from "./components/Toast";
import Footer from "./components/Footer";
import GenreSelector from "./components/GenreSelector";
import { useBookFilters } from "./hooks/useBookFilters";
import { useFocusTrap } from "./hooks/useFocusTrap";
import type { UserLibrary } from "./types/library";
import type { SearchBook } from "./types/searchBook";
import { useLocation, useNavigate } from "react-router";
import AppHeader from "./features/home/AppHeader";
import HomeIntro from "./features/home/HomeIntro";
import SearchBox from "./features/search/SearchBox";
import SearchResults from "./features/search/SearchResults";
import BookDetail from "./features/book/BookDetail";
import AuthDialog, { type AuthContext } from "./features/auth/AuthDialog";
import BottomTabs, { type TabKey } from "./features/home/BottomTabs";
import MoreSheet from "./features/home/MoreSheet";
import SettingsDialog from "./features/settings/SettingsDialog";
import CollectionPage from "./features/collection/CollectionPage";
import OwnedBook from "./features/collection/OwnedBook";
import WishlistPage from "./features/wishlist/WishlistPage";
import { HaveItDialog, ScanChoiceDialog, type ScanMode } from "./features/scan/ScanDialogs";
import {
  addWish,
  getShareToken,
  listWishlist,
  publishWishlist,
  removeWish,
  shareUrl,
  toWishBook,
  unpublishWishlist,
  type WishBook,
} from "./services/wishlist";
import { haveIt, type HaveItAnswer, type Loan } from "./utils/shelfChecks";
import Button from "./components/ui/Button";
import { EmptyState } from "./components/ui/Display";
import { detectIsbn } from "./utils/searchQuery";
import { auth, db } from "./firebase";
import {
  onAuthStateChanged,
  getRedirectResult,
  getIdTokenResult,
  type User,
} from "firebase/auth";
import {
  doc,
  setDoc,
  getDocs,
  deleteDoc,
  updateDoc,
  collection,
} from "firebase/firestore";
import { signOut } from "firebase/auth";
import { resizeImage } from "./firebase";
import {
  syncUserProfile,
  updateUserProfileStats,
} from "./services/userProfiles";
import { bulkAddBooks, fetchBookMetadata } from "./utils/bookApi";
import type { BulkAddResponse } from "./types/bulkAdd";
import { deduplicateAndRankBooks } from "./utils/searchRanking";
import {
  catalogErrorMessage,
  isCatalogRateLimited,
  searchCatalog,
} from "./services/catalogApi";
import ConfirmDialog from "./components/ConfirmDialog";
import { deleteCurrentUserAccount } from "./services/accountDeletion";
import { createCollectionBookDocument } from "./utils/collectionBookDocument";
import {
  BookTypeField,
  ReadingStatusField,
  type BookType,
  type ReadingStatus,
} from "./components/BookMetadata";

interface CollectionBook {
  isbn: string;
  title: string;
  authors: string[];
  addedAt: string;
  updatedAt?: string;
  isRead: boolean;
  customCoverUrl?: string;
  // Nouveaux champs pour l'édition complète
  publisher?: string;
  publishedDate?: string;
  description?: string;
  pageCount?: number;
  isManualEntry?: boolean; // Distinguer les livres manuels des scannés
  // Nouveaux champs pour les filtres (optionnels pour rétrocompatibilité)
  readingStatus?: ReadingStatus;
  bookType?: BookType;
  genre?: string;
  tags?: string[];
  // Nouveau champ pour les bibliothèques personnalisées
  libraries?: string[]; // IDs des bibliothèques
  categories?: string[]; // Catégories Google Books
  personalNote?: string; // Note personnelle de l'utilisateur
  notes?: string; // Ancien champ utilisé par l'ajout par lot
  metadataSources?: string[];
  coverSource?: string;
  coverRetrievedAt?: string;
  series?: string;
  volume?: string;
  collection?: string;
  language?: string;
  isFavorite?: boolean;
  /** Date de passage au statut « Lu » (bilan de lecture). */
  readAt?: string;
  loan?: Loan;
}

const getIsOnline = () =>
  typeof navigator !== "undefined" ? navigator.onLine : true;

function useModalCloseRequest<T extends HTMLElement>(
  ref: RefObject<T | null>,
  isActive: boolean,
  onClose: () => void,
) {
  useEffect(() => {
    if (!isActive) return;
    const modal = ref.current;
    if (!modal) return;

    const handleCloseRequest = () => onClose();
    modal.addEventListener("modal-close-request", handleCloseRequest);

    return () => {
      modal.removeEventListener("modal-close-request", handleCloseRequest);
    };
  }, [ref, isActive, onClose]);
}

type GoogleBook = SearchBook;

const canEnrichFromIsbn = (isbn?: string) =>
  Boolean(isbn && !/^(manual_|google_|openlib_)/.test(isbn));

async function enrichBookBeforeAdd(book: GoogleBook): Promise<GoogleBook> {
  if (!canEnrichFromIsbn(book.isbn)) return book;

  let metadata: Awaited<ReturnType<typeof fetchBookMetadata>> = null;
  try {
    metadata = await fetchBookMetadata(book.isbn as string);
  } catch {
    // Enrichissement facultatif : si la limite d'usage est atteinte, on
    // ajoute le livre avec les informations déjà connues.
    return book;
  }
  if (!metadata) return book;

  return {
    ...book,
    title: book.title || metadata.title,
    authors: book.authors?.length ? book.authors : metadata.authors,
    publisher: book.publisher || metadata.publisher,
    publishedDate: book.publishedDate || metadata.publishedDate,
    description: book.description || metadata.description,
    pageCount: book.pageCount || metadata.pageCount,
    categories: book.categories?.length
      ? book.categories
      : metadata.categories,
    imageLinks:
      book.imageLinks?.thumbnail || !metadata.thumbnail
        ? book.imageLinks
        : { thumbnail: metadata.thumbnail },
  };
}

const PENDING_ADD_KEY = "kodeks-ajout-en-attente";

const EMPTY_MANUAL_BOOK = {
  title: "",
  authors: "",
  publisher: "",
  publishedDate: "",
  description: "",
  pageCount: "",
  customCoverUrl: "",
  readingStatus: "a_lire" as ReadingStatus,
  bookType: "physique" as BookType,
  genre: "",
};

function App() {
  const [book, setBook] = useState<GoogleBook | null>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const cameFromResults = Boolean((location.state as { fromResults?: boolean } | null)?.fromResults);
  const [bookLookup, setBookLookup] = useState<"idle" | "loading" | "notfound" | "error">("idle");
  const [bookLookupError, setBookLookupError] = useState<string | null>(null);
  const [visibleResults, setVisibleResults] = useState(10);
  const [resultsSelectionMode, setResultsSelectionMode] = useState(false);
  const [authContext, setAuthContext] = useState<AuthContext | null>(null);
  const [showMore, setShowMore] = useState(false);
  const [wishlist, setWishlist] = useState<WishBook[]>([]);
  const [wishlistLoading, setWishlistLoading] = useState(false);
  const [wishlistError, setWishlistError] = useState<string | null>(null);
  const [shareToken, setShareToken] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  const [haveItOpen, setHaveItOpen] = useState(false);
  const [haveItLoading, setHaveItLoading] = useState(false);
  const [haveItError, setHaveItError] = useState<string | null>(null);
  const [haveItBook, setHaveItBook] = useState<SearchBook | null>(null);
  const [haveItAnswer, setHaveItAnswer] = useState<HaveItAnswer<CollectionBook> | null>(null);
  const wishIsbns = useMemo(() => new Set(wishlist.map((item) => item.isbn)), [wishlist]);
  const collectionMatch = location.pathname.match(/^\/collection(?:\/([^/]+))?\/?$/);
  const ownedIsbn = collectionMatch?.[1] ? decodeURIComponent(collectionMatch[1]) : null;
  const openCollection = () => {
    if (!location.pathname.startsWith("/collection")) navigate("/collection");
  };
  const [scanning, setScanning] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authStateResolved, setAuthStateResolved] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [collectionBooks, setCollectionBooks] = useState<CollectionBook[]>([]);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showCollectionModal, setShowCollectionModal] = useState(false);
  const [addingToCollection, setAddingToCollection] = useState(false);

  // États pour la sélection multiple
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedBooks, setSelectedBooks] = useState<string[]>([]);
  const [showBulkDeleteModal, setShowBulkDeleteModal] = useState(false);
  const [showBulkLibraryModal, setShowBulkLibraryModal] = useState(false);
  const [bulkLibrarySelection, setBulkLibrarySelection] = useState<string[]>(
    [],
  );
  const [addMessage, setAddMessage] = useState<{
    text: string;
    type: "success" | "error" | "warning" | "info";
  } | null>(null);
  const [authMessage, setAuthMessage] = useState<{
    text: string;
    type: "success" | "info";
  } | null>(null);
  const [selectedBook, setSelectedBook] = useState<CollectionBook | null>(null);
  const [bookPendingRemoval, setBookPendingRemoval] =
    useState<CollectionBook | null>(null);
  const [searchResults, setSearchResults] = useState<GoogleBook[]>([]);
  const [showSearchResults, setShowSearchResults] = useState(false);
  const searchScrollPositionRef = useRef(0);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [lastSearchQuery, setLastSearchQuery] = useState("");
  const [showManualAdd, setShowManualAdd] = useState(false);
  const [manualBook, setManualBook] = useState({ ...EMPTY_MANUAL_BOOK });
  const [manualFormError, setManualFormError] = useState<string | null>(null);
  const [resumeManualAddAfterAuth, setResumeManualAddAfterAuth] =
    useState(false);
  const [selectedSearchResults, setSelectedSearchResults] = useState<string[]>([]);
  const [showEditModal, setShowEditModal] = useState(false);
  const [bookToEdit, setBookToEdit] = useState<CollectionBook | null>(null);
  const [filters, setFilters] = useState<FilterState>({
    readingStatus: [],
    bookType: [],
    genre: [],
    yearRange: [null, null],
    pageRange: [null, null],
    authors: [],
    favorites: null,
    libraries: [],
  });
  const [userLibraries, setUserLibraries] = useState<UserLibrary[]>([]);
  const [selectedLibrariesForAdd, setSelectedLibrariesForAdd] = useState<
    string[]
  >([]);
  const [showLibraryManager, setShowLibraryManager] = useState(false);
  const [showAnnouncementManager, setShowAnnouncementManager] = useState(false);
  const [showUserManagement, setShowUserManagement] = useState(false);
  const [showShelfImport, setShowShelfImport] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [deleteAccountConfirmation, setDeleteAccountConfirmation] =
    useState("");
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [isOffline, setIsOffline] = useState(!getIsOnline());
  const isOfflineRef = useRef(isOffline);
  const [selectedLibraryView, setSelectedLibraryView] = useState<string | null>(
    null,
  ); // null = tous les livres
  const manualAddModalRef = useFocusTrap<HTMLDivElement>(showManualAdd);
  const bulkDeleteModalRef = useFocusTrap<HTMLDivElement>(showBulkDeleteModal);
  const userManagementModalRef =
    useFocusTrap<HTMLDivElement>(showUserManagement);

  const closeAuthModal = () => {
    setShowAuthModal(false);
    setAuthContext(null);
  };

  const closeManualAdd = () => {
    setShowManualAdd(false);
    setManualBook({ ...EMPTY_MANUAL_BOOK });
    setManualFormError(null);
    setResumeManualAddAfterAuth(false);
  };

  const openManualAdd = () => {
    setManualFormError(null);
    setShowManualAdd(true);
  };

  const authenticateBeforeManualAdd = () => {
    setResumeManualAddAfterAuth(true);
    setShowManualAdd(false);
    setAuthContext({ manualAdd: true });
    setShowAuthModal(true);
  };

  const closeBulkDeleteModal = () => setShowBulkDeleteModal(false);

  const closeSettingsModal = () => setShowSettings(false);

  const closeUserManagementModal = () => setShowUserManagement(false);

  const isOnline = () => !isOffline;

  const showOfflineMessage = (action: string) => {
    setAddMessage({
      text: `Vous êtes hors ligne - ${action} nécessite une connexion.`,
      type: "warning",
    });
    setTimeout(() => setAddMessage(null), 3000);
  };

  const showCatalogLimitMessage = (text: string) => {
    setAddMessage({ text, type: "warning" });
    setTimeout(() => setAddMessage(null), 6000);
  };

  const requireOnline = (action: string) => {
    if (isOnline()) return true;
    showOfflineMessage(action);
    return false;
  };

  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleOnline = () => {
      setIsOffline(false);
      setAddMessage({
        text: "Connexion rétablie - Vous êtes de nouveau en ligne.",
        type: "success",
      });
      setTimeout(() => setAddMessage(null), 3000);
    };
    const handleOffline = () => {
      setIsOffline(true);
      setAddMessage({
        text: "Vous êtes hors ligne - Mode lecture seule.",
        type: "warning",
      });
      setTimeout(() => setAddMessage(null), 3000);
    };
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  useEffect(() => {
    isOfflineRef.current = isOffline;
  }, [isOffline]);

  // Les résultats s'affichent juste sous la barre de recherche : on remonte
  // en haut au lancement d'une recherche, sans sauter par-dessus la barre.
  useEffect(() => {
    if (isSearching) window.scrollTo({ top: 0, behavior: "smooth" });
  }, [isSearching]);

  useModalCloseRequest(manualAddModalRef, showManualAdd, closeManualAdd);
  useModalCloseRequest(
    bulkDeleteModalRef,
    showBulkDeleteModal,
    closeBulkDeleteModal,
  );
  useModalCloseRequest(
    userManagementModalRef,
    showUserManagement,
    closeUserManagementModal,
  );

  // États pour le mode multi-scan
  const [scanMode, setScanMode] = useState<ScanMode>("single");
  const [bulkScannedIsbns, setBulkScannedIsbns] = useState<string[]>([]);
  const [showBulkConfirmModal, setShowBulkConfirmModal] = useState(false);
  const [showScanModeModal, setShowScanModeModal] = useState(false);

  useEffect(() => {
    const url = new URL(window.location.href);
    const action = url.searchParams.get("action");
    const view = url.searchParams.get("view");

    if (action === "scan") {
      setShowScanModeModal(true);
      url.searchParams.delete("action");
      window.history.replaceState(window.history.state, "", url);
      return;
    }

    if (view === "collection" && authStateResolved) {
      if (user) {
        navigate("/collection", { replace: true });
      } else {
        setShowAuthModal(true);
      }
    }
  }, [authStateResolved, user, navigate]);

  // État pour le menu d'export CSV
  const [showExportMenu, setShowExportMenu] = useState(false);

  // État pour le menu d'export PDF
  const [showExportMenuPdf, setShowExportMenuPdf] = useState(false);

  // État pour la recherche textuelle dans la collection
  const [collectionSearchQuery, setCollectionSearchQuery] = useState("");

  // Fermer le menu d'export si on clique ailleurs
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement;

      if (showExportMenu && !target.closest("[data-export-menu]")) {
        setShowExportMenu(false);
      }

      if (showExportMenuPdf && !target.closest("[data-export-menu-pdf]")) {
        setShowExportMenuPdf(false);
      }
    };

    document.addEventListener("click", handleClickOutside);
    return () => document.removeEventListener("click", handleClickOutside);
  }, [showExportMenu, showExportMenuPdf]);

  // États pour le post-scan confirmation
  const [showPostScanConfirm, setShowPostScanConfirm] = useState(false);
  const [scannedBookData, setScannedBookData] = useState<{
    isbn: string;
    title?: string;
    authors?: string[];
    publisher?: string;
    publishedDate?: string;
    description?: string;
    pageCount?: number;
    categories?: string[];
    coverUrl?: string;
    metadataSources?: string[];
    coverSource?: string;
    coverRetrievedAt?: string;
  } | null>(null);

  // Cache des ISBN existants pour anti-doublon
  const existingIsbnsSet = useMemo(() => {
    return new Set(collectionBooks.map((book) => book.isbn));
  }, [collectionBooks]);

  const handleDetected = async (code: string) => {
    setScanning(false);

    if (!isOnline()) {
      setAddMessage({
        text: "Hors ligne: details indisponibles. Vous pouvez ajouter le livre manuellement.",
        type: "error",
      });
      setTimeout(() => setAddMessage(null), 5000);
      setScannedBookData({
        isbn: code,
        title: "Titre inconnu",
      });
      setShowPostScanConfirm(true);
      return;
    }

    // Vibration mobile si disponible
    if (navigator.vibrate) {
      navigator.vibrate(200);
    }

    // Récupérer les données du livre avec fallback OpenLibrary
    try {
      const metadata = await fetchBookMetadata(code);

      if (metadata) {
        setScannedBookData({
          isbn: code,
          title: metadata.title,
          authors: metadata.authors,
          publisher: metadata.publisher,
          publishedDate: metadata.publishedDate,
          description: metadata.description,
          pageCount: metadata.pageCount,
          categories: metadata.categories,
          coverUrl: metadata.thumbnail,
          metadataSources: metadata.sources,
          coverSource: metadata.coverSource,
          coverRetrievedAt: metadata.coverRetrievedAt,
        });
        setShowPostScanConfirm(true);
      } else {
        // Pas de données trouvées, afficher avec données minimales
        setScannedBookData({
          isbn: code,
          title: "Titre inconnu",
        });
        setShowPostScanConfirm(true);
      }
    } catch (err) {
      console.error("Erreur lors de la recherche :", err);
      if (isCatalogRateLimited(err)) showCatalogLimitMessage(err.message);
      setScannedBookData({
        isbn: code,
        title: "Titre inconnu",
      });
      setShowPostScanConfirm(true);
    }
  };

  const handleTextSearch = async (query: string) => {
    if (!query.trim()) return;
    setLastSearchQuery(query.trim());

    if (!requireOnline("la recherche en ligne")) {
      setSearchResults([]);
      return;
    }

    setIsSearching(true);
    setSearchError(null);
    setShowSearchResults(true);
    setVisibleResults(10);
    try {
      const catalog = await searchCatalog({ mode: "text", query, limit: 20 });
      const allBooks: GoogleBook[] = catalog.books.map((catalogBook) => ({
        isbn: catalogBook.isbn,
        title: catalogBook.title,
        authors: catalogBook.authors,
        publisher: catalogBook.publisher,
        publishedDate: catalogBook.publishedDate,
        description: catalogBook.description,
        pageCount: catalogBook.pageCount,
        categories: catalogBook.categories,
        language: catalogBook.language,
        series: catalogBook.series,
        volume: catalogBook.volume,
        collection: catalogBook.collection,
        imageLinks: catalogBook.thumbnail
          ? { thumbnail: catalogBook.thumbnail }
          : undefined,
        coverUrls: catalogBook.coverUrls,
        source: catalogBook.sources.join(" + "),
        metadataSources: catalogBook.sources,
        coverSource: catalogBook.coverSource,
        coverRetrievedAt: catalogBook.coverRetrievedAt,
      }));
      setSearchResults(deduplicateAndRankBooks(allBooks, query));
      setShowSearchResults(true); // Afficher la section des résultats
    } catch (err) {
      console.error("Erreur lors de la recherche par texte :", err);
      setSearchResults([]);
      setShowSearchResults(true);
      setSearchError(catalogErrorMessage(err));
    } finally {
      setIsSearching(false);
    }
  };

  const handlePostScanConfirm = async () => {
    if (!scannedBookData || !user) return;

    setAddingToCollection(true);
    try {
      // Normaliser les données comme dans bulkAddBooks
      const bookData = createCollectionBookDocument(
        {
          ...scannedBookData,
          thumbnail: scannedBookData.coverUrl,
        },
        {
          readingStatus: "non_lu",
          libraries: selectedLibrariesForAdd,
        },
      );

      const bookRef = doc(
        db,
        `users/${user.uid}/collection`,
        scannedBookData.isbn,
      );
      await setDoc(bookRef, bookData);

      // Recharger la collection
      const collectionRef = collection(db, `users/${user.uid}/collection`);
      const snapshot = await getDocs(collectionRef);
      const books = snapshot.docs.map(
        (docSnap) => ({ ...docSnap.data() }) as CollectionBook,
      );
      setCollectionBooks(books);

      setAddMessage({
        text: "Livre ajouté avec succès !",
        type: "success",
      });

      setShowPostScanConfirm(false);
      setScannedBookData(null);
      setSelectedLibrariesForAdd([]);
    } catch (error) {
      console.error("Erreur lors de l'ajout:", error);
      setAddMessage({
        text: "Erreur lors de l'ajout du livre",
        type: "error",
      });
    } finally {
      setAddingToCollection(false);
    }
  };

  const handlePostScanCancel = () => {
    setShowPostScanConfirm(false);
    setScannedBookData(null);
    setSelectedLibrariesForAdd([]);
    setScanning(true); // Reprendre le scan
  };

  const handleManualBookSubmit = () => {
    if (!manualBook.title.trim()) {
      setManualFormError("Indiquez le titre du livre.");
      document.getElementById("manual-title")?.focus();
      return;
    }

    if (!user) {
      setManualFormError(
        "Connectez-vous pour enregistrer ce livre. Votre saisie sera conservée.",
      );
      return;
    }

    setManualFormError(null);

    const book = {
      title: manualBook.title,
      authors: manualBook.authors
        ? manualBook.authors.split(",").map((a) => a.trim())
        : [],
      publisher: manualBook.publisher || undefined,
      publishedDate: manualBook.publishedDate || undefined,
      description: manualBook.description || undefined,
      pageCount: manualBook.pageCount
        ? parseInt(manualBook.pageCount)
        : undefined,
      isbn: `manual_${crypto.randomUUID()}`,
      customCoverUrl: manualBook.customCoverUrl || undefined,
      readingStatus: manualBook.readingStatus,
      bookType: manualBook.bookType,
      genre: manualBook.genre.trim() || undefined,
    };

    setBook(book);
    setShowManualAdd(false);
    setManualBook({ ...EMPTY_MANUAL_BOOK });
  };

  const handleManualCoverUpload = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setManualFormError("Sélectionnez un fichier image.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setManualFormError("Le fichier doit faire moins de 5 Mo.");
      return;
    }

    try {
      setManualFormError(null);
      const base64Image = await resizeImage(file, 400, 0.8);
      setManualBook((prev) => ({ ...prev, customCoverUrl: base64Image }));
    } catch (error) {
      console.error("Erreur traitement image:", error);
      setManualFormError("L'image n'a pas pu être traitée.");
    }
  };

  const addToCollection = async (
    selectedLibraries?: string[],
    target: GoogleBook | null = book,
    owner: User | null = user,
  ) => {
    if (!owner || !target) return;
    const book = target;
    const user = owner;

    setAddingToCollection(true);
    setAddMessage(null);

    try {
      const enrichedBook = await enrichBookBeforeAdd(book);
      const ref = doc(db, `users/${user.uid}/collection`, book.isbn || "");
      const docData = createCollectionBookDocument(enrichedBook, {
        readingStatus: book.readingStatus || "a_lire",
        bookType: book.bookType || "physique",
        isManualEntry: book.isbn?.startsWith("manual_") || false,
        libraries: selectedLibraries,
      });

      await setDoc(ref, docData);

      await fetchCollection(user.uid);

      setAddMessage({
        text: `« ${book.title} » est dans votre collection.`,
        type: "success",
      });
    } catch (err) {
      console.error("Erreur ajout Firestore:", err);
      setAddMessage({
        text: "Erreur lors de l'ajout du livre",
        type: "error",
      });
    } finally {
      setAddingToCollection(false);
    }
  };

  const fetchCollection = useCallback(async (uid: string) => {
    try {
      const snapshot = await getDocs(collection(db, `users/${uid}/collection`));
      const list = snapshot.docs.map(
        (bookDocument) => bookDocument.data() as CollectionBook,
      );
      setCollectionBooks(list);
      const lastActivity =
        list
          .map((book) => book.updatedAt || book.addedAt)
          .filter((date): date is string => Boolean(date))
          .sort((a, b) => b.localeCompare(a))[0] ?? null;

      try {
        await updateUserProfileStats({
          uid,
          totalBooks: list.length,
          lastActivity,
        });
      } catch (error) {
        console.error("Erreur mise à jour stats utilisateur:", error);
      }
    } catch (err) {
      console.error("Erreur récupération collection:", err);
      if (isOfflineRef.current) {
        setAddMessage({
          text: "Hors ligne: impossible de charger la collection.",
          type: "error",
        });
        setTimeout(() => setAddMessage(null), 4000);
      }
    }
  }, []);

  const fetchUserLibraries = useCallback(async (uid: string) => {
    try {
      const snapshot = await getDocs(collection(db, `users/${uid}/libraries`));
      const libraries = snapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      })) as UserLibrary[];
      setUserLibraries(libraries);
      try {
        await updateUserProfileStats({
          uid,
          totalLibraries: libraries.length,
        });
      } catch (error) {
        console.error("Erreur mise à jour stats bibliothèques:", error);
      }
    } catch (err) {
      console.error("Erreur récupération bibliothèques:", err);
      // Si permissions manquantes, initialiser avec un tableau vide
      if (err instanceof Error && err.message.includes("permissions")) {
        setUserLibraries([]);
      }
      if (isOfflineRef.current) {
        setAddMessage({
          text: "Hors ligne: impossible de charger les bibliotheques.",
          type: "error",
        });
        setTimeout(() => setAddMessage(null), 4000);
      }
    }
  }, []);

  const createUserLibrary = async (
    library: Omit<UserLibrary, "id" | "createdAt">,
  ) => {
    if (!user) return;

    try {
      const libraryId = `lib_${Date.now()}_${Math.random()
        .toString(36)
        .substr(2, 9)}`;
      const ref = doc(db, `users/${user.uid}/libraries`, libraryId);

      // Nettoyer les données pour éviter les valeurs undefined
      const libraryData: Record<string, unknown> = {
        id: libraryId,
        name: library.name,
        createdAt: new Date().toISOString(),
      };

      if (library.description && library.description.trim()) {
        libraryData.description = library.description.trim();
      }
      if (library.color) libraryData.color = library.color;
      if (library.icon) libraryData.icon = library.icon;

      await setDoc(ref, libraryData);
      await fetchUserLibraries(user.uid);
      return libraryId;
    } catch (err) {
      console.error("Erreur création bibliothèque:", err);
    }
  };

  const updateUserLibrary = async (
    libraryId: string,
    library: Omit<UserLibrary, "id" | "createdAt">,
  ) => {
    if (!user) return;

    try {
      const ref = doc(db, `users/${user.uid}/libraries`, libraryId);

      // Nettoyer les données pour éviter les valeurs undefined
      const libraryData: Partial<UserLibrary> = {
        name: library.name,
      };

      if (library.description && library.description.trim()) {
        libraryData.description = library.description.trim();
      }
      if (library.color) libraryData.color = library.color;
      if (library.icon) libraryData.icon = library.icon;

      await updateDoc(ref, libraryData as Record<string, string>);
      await fetchUserLibraries(user.uid);
    } catch (err) {
      console.error("Erreur modification bibliothèque:", err);
      throw err;
    }
  };

  const deleteUserLibrary = async (libraryId: string) => {
    if (!user) return;

    try {
      await deleteDoc(doc(db, `users/${user.uid}/libraries`, libraryId));
      await fetchUserLibraries(user.uid);

      // Retirer cette bibliothèque de tous les livres
      const booksToUpdate = collectionBooks.filter((book) =>
        book.libraries?.includes(libraryId),
      );

      for (const book of booksToUpdate) {
        const updatedBook = {
          ...book,
          libraries: book.libraries?.filter((id: string) => id !== libraryId),
        };
        await updateBookInFirestore(updatedBook);
      }
    } catch (err) {
      console.error("Erreur suppression bibliothèque:", err);
    }
  };

  const checkAndSetupAdmin = useCallback(async (user: User | null) => {
    if (!user) {
      setIsAdmin(false);
      return;
    }

    try {
      const token = await getIdTokenResult(user, true);
      setIsAdmin(token.claims.admin === true);
    } catch (error) {
      console.error("Erreur vérification admin:", error);
      setIsAdmin(false);
    }
  }, []);

  useEffect(() => {
    const isChromeMobile =
      /Chrome/.test(navigator.userAgent) &&
      (/Android|iPhone|iPad|iPod|BlackBerry|Opera Mini|IEMobile|WPDesktop/i.test(
        navigator.userAgent,
      ) ||
        window.innerWidth <= 768);

    // Gérer le retour de redirection avec retry pour Chrome mobile
    const handleRedirectResult = async () => {
      try {
        const result = await getRedirectResult(auth);

        if (result?.user) {
          return;
        }

        // Chrome mobile fallback - forcer la vérification de l'état auth
        if (isChromeMobile) {
          // Check immédiat
          setTimeout(() => {
            // Vérification silencieuse
          }, 100);

          // Check après 1 seconde
          setTimeout(() => {
            // Vérification silencieuse
          }, 1000);

          // Check après 2 secondes
          setTimeout(() => {
            // Vérification silencieuse
          }, 2000);
        }
      } catch (err) {
        console.error("❌ App - Erreur de redirection:", err);
      }
    };

    handleRedirectResult();

    const unsubscribe = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      setAuthStateResolved(true);
      if (u) {
        try {
          await syncUserProfile(u);
        } catch (error) {
          console.error("Erreur synchronisation profil utilisateur:", error);
        }
        // Vérifier et configurer le statut admin
        await checkAndSetupAdmin(u);
        fetchCollection(u.uid);
        fetchUserLibraries(u.uid);
        setAuthMessage({
          text: `Connecté en tant que ${u.displayName}`,
          type: "success",
        });
        setTimeout(() => setAuthMessage(null), 3000);
        if (resumeManualAddAfterAuth) {
          setShowAuthModal(false);
          setShowManualAdd(true);
          setResumeManualAddAfterAuth(false);
        }
      } else {
        setIsAdmin(false);
        setCollectionBooks([]);
        setUserLibraries([]);
      }
    });

    return () => unsubscribe();
  }, [
    checkAndSetupAdmin,
    fetchCollection,
    fetchUserLibraries,
    resumeManualAddAfterAuth,
  ]);

  const removeFromCollection = async (isbn: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, `users/${user.uid}/collection`, isbn));
      fetchCollection(user.uid);
    } catch (err) {
      console.error("Erreur suppression Firestore:", err);
    }
  };

  const updateBookCover = async (
    isbn: string,
    newCoverUrl: string | null | undefined,
  ) => {
    if (!user) return;

    try {
      const bookToUpdate = collectionBooks.find((book) => book.isbn === isbn);
      if (!bookToUpdate) return;

      const ref = doc(db, `users/${user.uid}/collection`, isbn);
      const docData = { ...bookToUpdate };
      docData.updatedAt = new Date().toISOString();

      if (newCoverUrl) {
        docData.customCoverUrl = newCoverUrl;
      } else {
        // Supprimer le champ au lieu de le mettre à undefined
        delete docData.customCoverUrl;
      }
      delete docData.coverSource;
      delete docData.coverRetrievedAt;

      await setDoc(ref, docData);

      // Mettre à jour les états locaux
      fetchCollection(user.uid);
      if (selectedBook && selectedBook.isbn === isbn) {
        const updatedBook = { ...selectedBook };
        if (newCoverUrl) {
          updatedBook.customCoverUrl = newCoverUrl;
        } else {
          delete updatedBook.customCoverUrl;
        }
        delete updatedBook.coverSource;
        delete updatedBook.coverRetrievedAt;
        setSelectedBook(updatedBook);
      }
    } catch (err) {
      console.error("Erreur mise à jour couverture:", err);
    }
  };

  const updateBookInFirestore = async (updatedBook: CollectionBook) => {
    if (!user) return;

    try {
      const ref = doc(db, `users/${user.uid}/collection`, updatedBook.isbn);

      // Fonction pour nettoyer récursivement les valeurs undefined
      const cleanObject = (obj: unknown): unknown => {
        if (obj === null || obj === undefined) return null;
        if (Array.isArray(obj)) return obj.filter((item) => item !== undefined);
        if (typeof obj === "object") {
          const cleaned: Record<string, unknown> = {};
          for (const [key, value] of Object.entries(
            obj as Record<string, unknown>,
          )) {
            if (value !== undefined) {
              cleaned[key] = cleanObject(value);
            }
          }
          return cleaned;
        }
        return obj;
      };

      // Nettoyer complètement l'objet livre
      const cleanedBook = cleanObject({
        isbn: updatedBook.isbn,
        title: updatedBook.title,
        authors: updatedBook.authors || [],
        addedAt: updatedBook.addedAt,
        updatedAt: new Date().toISOString(),
        isRead: updatedBook.isRead,
        readingStatus:
          updatedBook.readingStatus || (updatedBook.isRead ? "lu" : "a_lire"),
        bookType: updatedBook.bookType || "physique",
        customCoverUrl: updatedBook.customCoverUrl,
        publisher: updatedBook.publisher,
        publishedDate: updatedBook.publishedDate,
        description: updatedBook.description,
        pageCount: updatedBook.pageCount,
        isManualEntry: updatedBook.isManualEntry,
        genre: updatedBook.genre,
        tags: updatedBook.tags,
        libraries: updatedBook.libraries,
        categories: updatedBook.categories,
        personalNote: updatedBook.personalNote,
        notes: updatedBook.notes,
      });

      await setDoc(ref, cleanedBook);

      // Mettre à jour les états locaux
      fetchCollection(user.uid);
      if (selectedBook && selectedBook.isbn === updatedBook.isbn) {
        setSelectedBook(updatedBook);
      }
    } catch (err) {
      console.error("Erreur mise à jour livre:", err);
    }
  };

  const handleEditBook = (book: CollectionBook) => {
    setBookToEdit(book);
    setShowEditModal(true);
  };

  const handleSaveEditedBook = (updatedBook: CollectionBook) => {
    updateBookInFirestore(updatedBook);
    setShowEditModal(false);
    setBookToEdit(null);
  };

  const handleStatusChange = async (isbn: string, newStatus: string) => {
    if (!user) return;

    const bookToUpdate = collectionBooks.find((book) => book.isbn === isbn);
    if (!bookToUpdate) return;

    const updatedBook = {
      ...bookToUpdate,
      readingStatus: newStatus as
        | "lu"
        | "non_lu"
        | "a_lire"
        | "en_cours"
        | "abandonne",
      isRead: newStatus === "lu", // Sync avec l'ancien champ isRead
      readAt:
        newStatus === "lu"
          ? bookToUpdate.readAt || new Date().toISOString()
          : undefined,
    };

    await updateBookInFirestore(updatedBook);
  };

  const handleTypeChange = async (isbn: string, newType: string) => {
    if (!user) return;

    const bookToUpdate = collectionBooks.find((book) => book.isbn === isbn);
    if (!bookToUpdate) return;

    const updatedBook = {
      ...bookToUpdate,
      bookType: newType as "physique" | "numerique" | "audio",
    };

    await updateBookInFirestore(updatedBook);
  };

  const handleLibraryToggle = async (isbn: string, libraryId: string) => {
    if (!user) return;

    const bookToUpdate = collectionBooks.find((book) => book.isbn === isbn);
    if (!bookToUpdate) return;

    const currentLibraries = bookToUpdate.libraries || [];
    let updatedLibraries: string[];

    if (currentLibraries.includes(libraryId)) {
      // Retirer la bibliothèque
      updatedLibraries = currentLibraries.filter(
        (id: string) => id !== libraryId,
      );
    } else {
      // Ajouter la bibliothèque
      updatedLibraries = [...currentLibraries, libraryId];
    }

    const updatedBook = {
      ...bookToUpdate,
      libraries: updatedLibraries.length > 0 ? updatedLibraries : undefined,
    };

    await updateBookInFirestore(updatedBook);
  };

  // Handler pour sélection du mode de scan
  const handleScanModeSelect = (mode: ScanMode) => {
    setScanMode(mode);
    setScanning(true);
    setShowScanModeModal(false);
  };

  // Handlers pour le mode multi-scan
  const handleBulkScanComplete = (isbns: string[]) => {
    setBulkScannedIsbns(isbns);
    setScanning(false);
    setShowBulkConfirmModal(true);
  };

  const addBooksByIsbn = async (
    isbns: string[],
    personalNotes: Record<string, string>,
    selectedLibraries?: string[],
  ): Promise<BulkAddResponse> => {
    if (!user) {
      setAddMessage({
        text: "Vous devez être connecté pour ajouter des livres",
        type: "error",
      });
      throw new Error("Vous devez être connecté pour ajouter des livres.");
    }

    if (!requireOnline("l'ajout par lot")) {
      throw new Error("Une connexion est nécessaire pour ajouter ces livres.");
    }

    const response: BulkAddResponse = await bulkAddBooks(
      isbns,
      user.uid,
      db,
      collectionBooks,
      personalNotes,
      selectedLibraries,
    );

    // Recharger la collection depuis Firestore
    const collectionRef = collection(db, `users/${user.uid}/collection`);
    const snapshot = await getDocs(collectionRef);
    const books = snapshot.docs.map(
      (doc) => ({ ...doc.data() }) as CollectionBook,
    );
    setCollectionBooks(books);

    // Afficher le feedback
    const { added, duplicates, errors } = response;
    let message = "";

    if (added.length > 0) {
      message += `${added.length} livre${added.length > 1 ? "s" : ""} ajouté${
        added.length > 1 ? "s" : ""
      } avec succès`;
    }
    if (duplicates.length > 0) {
      message += message
        ? ` • ${duplicates.length} doublon${
            duplicates.length > 1 ? "s" : ""
          } ignoré${duplicates.length > 1 ? "s" : ""}`
        : `${duplicates.length} doublon${
            duplicates.length > 1 ? "s" : ""
          } ignoré${duplicates.length > 1 ? "s" : ""}`;
    }
    if (errors.length > 0) {
      message += message
        ? ` • ${errors.length} erreur${errors.length > 1 ? "s" : ""}`
        : `${errors.length} erreur${errors.length > 1 ? "s" : ""}`;
    }

    setAddMessage({
      text: message || "Opération terminée",
      type: errors.length > 0 && added.length === 0 ? "error" : "success",
    });
    return response;
  };

  const handleBulkAddConfirm = async (
    isbns: string[],
    personalNotes: Record<string, string>,
    selectedLibraries?: string[],
  ) => {
    try {
      await addBooksByIsbn(isbns, personalNotes, selectedLibraries);

      // Fermer la modale
      setShowBulkConfirmModal(false);
      setBulkScannedIsbns([]);
    } catch (error) {
      console.error("Erreur lors de l'ajout groupé:", error);
      setAddMessage({
        text: "Erreur lors de l'ajout des livres",
        type: "error",
      });
      setTimeout(() => setAddMessage(null), 5000);
    }
  };

  const handleShelfImportConfirm = async (
    isbns: string[],
    selectedLibraries?: string[],
  ) => {
    try {
      await addBooksByIsbn(isbns, {}, selectedLibraries);
      setShowShelfImport(false);
    } catch (error) {
      console.error("Erreur lors de l'import d'étagère:", error);
      setAddMessage({
        text: "Erreur lors de l'ajout des livres sélectionnés",
        type: "error",
      });
      throw error;
    }
  };

  const handleBulkAddCancel = () => {
    setShowBulkConfirmModal(false);
    setBulkScannedIsbns([]);
  };

  const handleBulkAddToLibraries = async () => {
    if (!user || bulkLibrarySelection.length === 0) return;

    try {
      for (const isbn of selectedBooks) {
        const book = collectionBooks.find((b) => b.isbn === isbn);
        if (!book) continue;

        const existingLibraries = book.libraries || [];
        const newLibraries = [
          ...new Set([...existingLibraries, ...bulkLibrarySelection]),
        ];

        const updatedBook = {
          ...book,
          libraries: newLibraries,
        };

        await updateBookInFirestore(updatedBook);
      }

      await fetchCollection(user.uid);

      setAddMessage({
        text: `${selectedBooks.length} livre${selectedBooks.length > 1 ? "s" : ""} ajouté${selectedBooks.length > 1 ? "s" : ""} à ${bulkLibrarySelection.length} bibliothèque${bulkLibrarySelection.length > 1 ? "s" : ""}`,
        type: "success",
      });

      setShowBulkLibraryModal(false);
      setBulkLibrarySelection([]);
      setSelectedBooks([]);
      setSelectionMode(false);
    } catch (error) {
      console.error("Erreur lors de l'ajout aux bibliothèques:", error);
      setAddMessage({
        text: "Erreur lors de l'ajout aux bibliothèques",
        type: "error",
      });
    }
  };

  const exportCollectionToCSV = (libraryId?: string) => {
    const booksToExport = libraryId
      ? collectionBooks.filter((book) => book.libraries?.includes(libraryId))
      : collectionBooks;

    const libraryName = libraryId
      ? userLibraries.find((lib) => lib.id === libraryId)?.name
      : null;

    if (booksToExport.length === 0) {
      setAddMessage({
        text: libraryId
          ? "Aucun livre dans cette bibliothèque"
          : "Aucun livre à exporter",
        type: "error",
      });
      setTimeout(() => setAddMessage(null), 3000);
      return;
    }

    // Fonction pour formater les dates
    const formatDate = (dateString: string) => {
      if (!dateString) return "";
      try {
        const date = new Date(dateString);
        const day = date.getDate().toString().padStart(2, "0");
        const month = (date.getMonth() + 1).toString().padStart(2, "0");
        const year = date.getFullYear();
        const hours = date.getHours().toString().padStart(2, "0");
        const minutes = date.getMinutes().toString().padStart(2, "0");
        return `${day}/${month}/${year} ${hours}:${minutes}`;
      } catch {
        return dateString;
      }
    };

    // Calculer les statistiques
    const stats = {
      lu: 0,
      non_lu: 0,
      a_lire: 0,
      en_cours: 0,
      abandonne: 0,
    };

    booksToExport.forEach((book) => {
      const status = book.readingStatus || (book.isRead ? "lu" : "non_lu");
      stats[status as keyof typeof stats]++;
    });

    // Créer les métadonnées
    const now = new Date();
    const exportDate = formatDate(now.toISOString());
    const metadata = [
      "# Export Kodeks",
      `# Date: ${exportDate}`,
      `# Bibliothèque: ${libraryName || "Collection complète"}`,
      `# Nombre de livres: ${booksToExport.length}`,
      `# Statistiques: ${stats.lu} lu${stats.lu > 1 ? "s" : ""} | ${
        stats.a_lire
      } à lire | ${stats.en_cours} en cours | ${stats.non_lu} non lu${
        stats.non_lu > 1 ? "s" : ""
      } | ${stats.abandonne} abandonné${stats.abandonne > 1 ? "s" : ""}`,
      "#",
      "# ==========================================",
      "#",
    ];

    // Créer les en-têtes CSV
    const headers = [
      "ISBN",
      "Titre",
      "Auteurs",
      "Éditeur",
      "Date de publication",
      "Nombre de pages",
      "Catégories",
      "Statut de lecture",
      "Type de livre",
      "Note personnelle",
      "Bibliothèques",
      "Date d'ajout",
    ];

    // Convertir les livres en lignes CSV
    const rows = booksToExport.map((book) => {
      const status = book.readingStatus || (book.isRead ? "lu" : "non_lu");
      const statusLabels = {
        lu: "Lu",
        non_lu: "Non lu",
        a_lire: "À lire",
        en_cours: "En cours",
        abandonne: "Abandonné",
      };

      const typeLabels = {
        physique: "Physique",
        numerique: "Numérique",
        audio: "Audio",
      };

      const libraryNames = book.libraries
        ?.map((libId) => userLibraries.find((lib) => lib.id === libId)?.name)
        .filter(Boolean)
        .join("; ");

      return [
        book.isbn || "",
        book.title || "",
        book.authors?.join("; ") || "",
        book.publisher || "",
        book.publishedDate || "",
        book.pageCount?.toString() || "",
        book.categories?.join("; ") || "",
        statusLabels[status as keyof typeof statusLabels] || "",
        typeLabels[(book.bookType || "physique") as keyof typeof typeLabels] ||
          "",
        book.personalNote || book.notes || "",
        libraryNames || "",
        formatDate(book.addedAt) || "",
      ];
    });

    // Échapper les champs contenant des virgules, guillemets ou retours à la ligne
    const escapeCSV = (value: string) => {
      if (value.includes(",") || value.includes('"') || value.includes("\n")) {
        return `"${value.replace(/"/g, '""')}"`;
      }
      return value;
    };

    // Construire le CSV
    const csvContent = [
      ...metadata,
      headers.map(escapeCSV).join(","),
      ...rows.map((row) => row.map(escapeCSV).join(",")),
    ].join("\n");

    // Créer le blob et télécharger
    const blob = new Blob(["\ufeff" + csvContent], {
      type: "text/csv;charset=utf-8;",
    });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    const filename =
      libraryId && libraryName
        ? `kodeks-${libraryName.toLowerCase().replace(/\s+/g, "-")}-${
            new Date().toISOString().split("T")[0]
          }.csv`
        : `kodeks-collection-${new Date().toISOString().split("T")[0]}.csv`;
    link.setAttribute("download", filename);
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    setAddMessage({
      text:
        libraryId && libraryName
          ? `${booksToExport.length} livre${
              booksToExport.length > 1 ? "s" : ""
            } de "${libraryName}" exporté${booksToExport.length > 1 ? "s" : ""}`
          : `${booksToExport.length} livre${
              booksToExport.length > 1 ? "s" : ""
            } exporté${booksToExport.length > 1 ? "s" : ""}`,
      type: "success",
    });
    setTimeout(() => setAddMessage(null), 3000);
    setShowExportMenu(false); // Fermer le menu après export
  };

  const exportCollectionToPDF = async (libraryId?: string) => {
    const booksToExport = libraryId
      ? collectionBooks.filter((book) => book.libraries?.includes(libraryId))
      : collectionBooks;

    const libraryName = libraryId
      ? userLibraries.find((lib) => lib.id === libraryId)?.name
      : null;

    if (booksToExport.length === 0) {
      setAddMessage({
        text: libraryId
          ? "Aucun livre dans cette bibliothèque"
          : "Aucun livre à exporter",
        type: "error",
      });
      setTimeout(() => setAddMessage(null), 3000);
      return;
    }

    try {
      const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
        import("jspdf"),
        import("jspdf-autotable"),
      ]);
      // Créer le document PDF en mode paysage (landscape) pour avoir plus d'espace
      const doc = new jsPDF({
        orientation: "landscape",
        unit: "mm",
        format: "a4",
      });

      // Fonction pour formater les dates
      const formatDate = (dateString: string) => {
        if (!dateString) return "";
        try {
          const date = new Date(dateString);
          const day = date.getDate().toString().padStart(2, "0");
          const month = (date.getMonth() + 1).toString().padStart(2, "0");
          const year = date.getFullYear();
          return `${day}/${month}/${year}`;
        } catch {
          return dateString;
        }
      };

      // Calculer les statistiques
      const stats = {
        lu: 0,
        non_lu: 0,
        a_lire: 0,
        en_cours: 0,
        abandonne: 0,
      };

      booksToExport.forEach((book) => {
        const status = book.readingStatus || (book.isRead ? "lu" : "non_lu");
        if (status in stats) {
          stats[status as keyof typeof stats]++;
        }
      });

      const statusLabels: Record<string, string> = {
        lu: "Lu",
        non_lu: "Non lu",
        a_lire: "À lire",
        en_cours: "En cours",
        abandonne: "Abandonné",
      };

      const typeLabels: Record<string, string> = {
        physique: "Physique",
        numerique: "Numérique",
        audio: "Audio",
      };

      // Charger et ajouter le logo Kodeks
      const logoImg = new Image();
      logoImg.src = "/KodeksLogo.png";

      await new Promise<void>((resolve) => {
        logoImg.onload = () => {
          try {
            // Ajouter le logo en haut à gauche (30x30px)
            doc.addImage(logoImg, "PNG", 14, 10, 30, 30);
            resolve();
          } catch (error) {
            console.error("Erreur lors de l'ajout du logo:", error);
            resolve(); // Continuer même si le logo échoue
          }
        };
        logoImg.onerror = () => {
          console.warn("Logo non trouvé, continuation sans logo");
          resolve();
        };
      });

      // En-tête personnalisé
      doc.setFontSize(22);
      doc.setTextColor(37, 99, 235); // Bleu #2563eb
      doc.setFont("helvetica", "bold");
      doc.text("Kodeks - Ma Collection", 50, 20);

      doc.setFontSize(12);
      doc.setTextColor(100, 116, 139); // Gris #64748b
      doc.setFont("helvetica", "normal");

      const exportDateStr = formatDate(new Date().toISOString());
      doc.text(
        libraryName ? `Bibliothèque : ${libraryName}` : "Collection complète",
        50,
        28,
      );
      doc.text(`Date d'export : ${exportDateStr}`, 50, 34);

      // Ligne séparatrice bleue
      doc.setDrawColor(37, 99, 235); // Bleu #2563eb
      doc.setLineWidth(0.5);
      doc.line(14, 42, 283, 42);

      // Statistiques
      doc.setFontSize(10);
      doc.setTextColor(71, 85, 105); // Gris foncé
      let statsText = `Total : ${booksToExport.length} livre${booksToExport.length > 1 ? "s" : ""}`;
      if (stats.lu > 0) statsText += ` | Lu : ${stats.lu}`;
      if (stats.non_lu > 0) statsText += ` | Non lu : ${stats.non_lu}`;
      if (stats.a_lire > 0) statsText += ` | À lire : ${stats.a_lire}`;
      if (stats.en_cours > 0) statsText += ` | En cours : ${stats.en_cours}`;
      if (stats.abandonne > 0) statsText += ` | Abandonné : ${stats.abandonne}`;

      doc.text(statsText, 14, 50);

      // Préparer les données du tableau avec TOUTES les colonnes
      const tableData = booksToExport.map((book) => {
        const status = book.readingStatus || (book.isRead ? "lu" : "non_lu");
        const libraryNames = book.libraries
          ?.map((libId) => userLibraries.find((lib) => lib.id === libId)?.name)
          .filter(Boolean)
          .join(", ");

        return [
          book.isbn || "-",
          book.title || "-",
          book.authors?.join(", ") || "-",
          book.publisher || "-",
          book.publishedDate || "-",
          book.pageCount?.toString() || "-",
          book.categories?.join(", ") || "-",
          statusLabels[status] || "-",
          typeLabels[book.bookType || "physique"] || "-",
          book.personalNote || book.notes || "-",
          libraryNames || "-",
          formatDate(book.addedAt) || "-",
        ];
      });

      // Créer le tableau avec autoTable
      autoTable(doc, {
        head: [
          [
            "ISBN",
            "Titre",
            "Auteurs",
            "Éditeur",
            "Date pub.",
            "Pages",
            "Catégories",
            "Statut",
            "Type",
            "Note",
            "Bibliothèques",
            "Ajouté le",
          ],
        ],
        body: tableData,
        startY: 56,
        styles: {
          fontSize: 8,
          cellPadding: 2,
          overflow: "linebreak",
          textColor: [51, 65, 85], // Texte gris foncé
        },
        headStyles: {
          fillColor: [37, 99, 235], // Bleu #2563eb
          textColor: [255, 255, 255], // Texte blanc
          fontStyle: "bold",
          halign: "center",
        },
        alternateRowStyles: {
          fillColor: [241, 245, 249], // Gris très clair #f1f5f9
        },
        columnStyles: {
          0: { cellWidth: 20 }, // ISBN
          1: { cellWidth: 35 }, // Titre
          2: { cellWidth: 30 }, // Auteurs
          3: { cellWidth: 25 }, // Éditeur
          4: { cellWidth: 18 }, // Date pub
          5: { cellWidth: 12 }, // Pages
          6: { cellWidth: 25 }, // Catégories
          7: { cellWidth: 18 }, // Statut
          8: { cellWidth: 18 }, // Type
          9: { cellWidth: 25 }, // Note
          10: { cellWidth: 25 }, // Bibliothèques
          11: { cellWidth: 20 }, // Ajouté le
        },
        margin: { top: 56, left: 14, right: 14 },
      });

      const exportAttribution = "Généré par Kodeks - Développé par GregDev";
      const lastAutoTable = (doc as { lastAutoTable?: { finalY?: number } })
        .lastAutoTable;
      const pageHeight = doc.internal.pageSize.getHeight();
      const attributionY = Math.min(
        (lastAutoTable?.finalY ?? 56) + 6,
        pageHeight - 16,
      );

      doc.setPage(doc.getNumberOfPages());
      doc.setFontSize(9);
      doc.setTextColor(148, 163, 184); // Gris clair
      doc.text(exportAttribution, 14, attributionY);

      // Ajouter pied de page sur toutes les pages
      const totalPages = doc.getNumberOfPages();
      for (let i = 1; i <= totalPages; i++) {
        doc.setPage(i);
        doc.setFontSize(9);
        doc.setTextColor(148, 163, 184); // Gris clair

        // Numéro de page au centre
        doc.text(
          `Page ${i} / ${totalPages}`,
          doc.internal.pageSize.getWidth() / 2,
          doc.internal.pageSize.getHeight() - 10,
          { align: "center" },
        );

        // Date de génération à droite
        doc.text(
          `Généré le ${exportDateStr}`,
          doc.internal.pageSize.getWidth() - 14,
          doc.internal.pageSize.getHeight() - 10,
          { align: "right" },
        );
      }

      // Nom du fichier
      const timestamp = new Date().toISOString().split("T")[0];
      const filename = libraryName
        ? `kodeks-${libraryName.toLowerCase().replace(/\s+/g, "-")}-${timestamp}.pdf`
        : `kodeks-collection-${timestamp}.pdf`;

      // Sauvegarder le PDF
      doc.save(filename);

      setAddMessage({
        text:
          libraryId && libraryName
            ? `PDF "${libraryName}" exporté avec succès`
            : `PDF de la collection exporté avec succès`,
        type: "success",
      });
    } catch (error) {
      console.error("Erreur lors de l'export PDF:", error);
      setAddMessage({
        text: "Erreur lors de l'export PDF",
        type: "error",
      });
    }

    setTimeout(() => setAddMessage(null), 3000);
    setShowExportMenuPdf(false);
  };

  const openSearchBook = (target: GoogleBook) => {
    searchScrollPositionRef.current = window.scrollY;
    setBook(target);
    setBookLookup("idle");
    navigate(`/livre/${encodeURIComponent(target.isbn || "sans-isbn")}`, {
      state: { fromResults: showSearchResults },
    });
  };

  const leaveBook = () => {
    if (cameFromResults) navigate(-1);
    else navigate("/");
  };

  const goHome = () => {
    setScanning(false);
    setShowSearchResults(false);
    setResultsSelectionMode(false);
    setSelectedSearchResults([]);
    if (location.pathname !== "/") navigate("/");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Ajouter le livre affiché ; un visiteur crée d'abord son compte, puis le
  // livre est ajouté tout seul (même après la redirection de Google).
  const requestAddBook = () => {
    if (!book) return;
    if (user) {
      void addToCollection();
      return;
    }
    try {
      sessionStorage.setItem(PENDING_ADD_KEY, JSON.stringify(book));
    } catch {
      // Stockage indisponible : l'ajout se fera à la main après connexion.
    }
    setAuthContext({ bookTitle: book.title });
    setShowAuthModal(true);
  };

  // Adresse /livre/:isbn : charge la fiche ; retour à « / » : réaffiche les résultats.
  useEffect(() => {
    const match = location.pathname.match(/^\/livre\/([^/]+)\/?$/);
    if (!match) {
      if (book) setBook(null);
      setBookLookup("idle");
      if (location.pathname === "/" && searchResults.length > 0 && showSearchResults) {
        requestAnimationFrame(() => window.scrollTo({ top: searchScrollPositionRef.current, behavior: "auto" }));
      }
      return;
    }
    const id = decodeURIComponent(match[1]);
    if (book && (book.isbn || "sans-isbn") === id) return;
    const isbn = detectIsbn(id) ?? (/^[\dX]{10,13}$/i.test(id) ? id : null);
    if (!isbn) {
      navigate("/", { replace: true });
      return;
    }
    let cancelled = false;
    setBookLookup("loading");
    setBookLookupError(null);
    fetchBookMetadata(isbn)
      .then((metadata) => {
        if (cancelled) return;
        if (!metadata) {
          setBookLookup("notfound");
          return;
        }
        setBook({
          ...metadata,
          isbn,
          imageLinks: metadata.thumbnail ? { thumbnail: metadata.thumbnail } : undefined,
          metadataSources: metadata.sources,
        });
        setBookLookup("idle");
      })
      .catch((error) => {
        if (cancelled) return;
        setBookLookupError(catalogErrorMessage(error));
        setBookLookup("error");
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- la fiche suit seulement l'adresse
  }, [location.pathname]);

  // /collection et /collection/:isbn suivent l'adresse (bouton Retour du téléphone compris).
  useEffect(() => {
    setShowCollectionModal(Boolean(collectionMatch));
    if (!collectionMatch) {
      setSelectionMode(false);
      setSelectedBooks([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- suit seulement l'adresse
  }, [location.pathname]);

  const ownedBook = ownedIsbn ? collectionBooks.find((item) => item.isbn === ownedIsbn) ?? null : null;
  useEffect(() => {
    setSelectedBook(ownedBook);
  }, [ownedBook]);

  const handleFavoriteToggle = async (isbn: string) => {
    const target = collectionBooks.find((item) => item.isbn === isbn);
    if (!target) return;
    await updateBookInFirestore({ ...target, isFavorite: !target.isFavorite });
  };

  // Liste d'envies : chargée à la connexion.
  useEffect(() => {
    if (!user) {
      setWishlist([]);
      setShareToken(null);
      return;
    }
    let cancelled = false;
    setWishlistLoading(true);
    Promise.all([listWishlist(user.uid), getShareToken(user.uid)])
      .then(([items, token]) => {
        if (cancelled) return;
        setWishlist(items);
        setShareToken(token);
        setWishlistError(null);
      })
      .catch(() => !cancelled && setWishlistError("La liste d'envies n'a pas pu être chargée."))
      .finally(() => !cancelled && setWishlistLoading(false));
    return () => {
      cancelled = true;
    };
  }, [user]);

  // Garde la copie publique à jour quand la liste est partagée.
  const syncSharedWishlist = async (items: WishBook[]) => {
    if (!user || !shareToken) return;
    try {
      await publishWishlist(user.uid, user.displayName ?? "", items);
    } catch {
      setWishlistError("La liste partagée n'a pas pu être mise à jour.");
    }
  };

  const toggleWish = async (target: SearchBook) => {
    if (!user) {
      setAuthContext(null);
      setShowAuthModal(true);
      return;
    }
    const wish = toWishBook(target);
    if (!wish) return;
    try {
      let next: WishBook[];
      if (wishIsbns.has(wish.isbn)) {
        await removeWish(user.uid, wish.isbn);
        next = wishlist.filter((item) => item.isbn !== wish.isbn);
        setAddMessage({ text: `« ${wish.title} » retiré de vos envies.`, type: "success" });
      } else {
        await addWish(user.uid, wish);
        next = [wish, ...wishlist];
        setAddMessage({ text: `« ${wish.title} » est dans vos envies.`, type: "success" });
      }
      setWishlist(next);
      await syncSharedWishlist(next);
    } catch {
      setAddMessage({ text: "La liste d'envies n'a pas pu être modifiée.", type: "error" });
    }
  };

  const removeWishItem = async (isbn: string) => {
    if (!user) return;
    await removeWish(user.uid, isbn);
    const next = wishlist.filter((item) => item.isbn !== isbn);
    setWishlist(next);
    await syncSharedWishlist(next);
  };

  const moveWishToCollection = async (wish: WishBook) => {
    if (!user) return;
    await addToCollection(
      undefined,
      {
        isbn: wish.isbn,
        title: wish.title,
        authors: wish.authors,
        publisher: wish.publisher,
        publishedDate: wish.publishedDate,
        series: wish.series,
        volume: wish.volume,
        imageLinks: wish.coverUrl ? { thumbnail: wish.coverUrl } : undefined,
      },
      user,
    );
    await removeWishItem(wish.isbn);
  };

  const shareWishlist = async () => {
    if (!user) return;
    setSharing(true);
    try {
      setShareToken(await publishWishlist(user.uid, user.displayName ?? "", wishlist));
      setWishlistError(null);
    } catch {
      setWishlistError("Le lien n'a pas pu être créé. Réessayez dans un instant.");
    } finally {
      setSharing(false);
    }
  };

  const unshareWishlist = async () => {
    if (!user) return;
    setSharing(true);
    try {
      await unpublishWishlist(user.uid);
      setShareToken(null);
    } catch {
      setWishlistError("Le lien n'a pas pu être retiré. Réessayez dans un instant.");
    } finally {
      setSharing(false);
    }
  };

  const handleLend = async (isbn: string, to: string | null) => {
    const target = collectionBooks.find((item) => item.isbn === isbn);
    if (!target) return;
    await updateBookInFirestore({
      ...target,
      loan: to ? { to, since: new Date().toISOString() } : undefined,
    });
  };

  // « Je l'ai déjà ? » : réponse immédiate si le livre est là, sinon fiche du catalogue.
  const handleCheckDetected = async (code: string) => {
    setScanning(false);
    navigator.vibrate?.(120);
    setHaveItOpen(true);
    setHaveItError(null);
    const owned = collectionBooks.find((item) => item.isbn === code);
    if (owned) {
      setHaveItBook({ ...owned, imageLinks: owned.customCoverUrl ? { thumbnail: owned.customCoverUrl } : undefined });
      setHaveItAnswer(haveIt(code, collectionBooks));
      setHaveItLoading(false);
      return;
    }
    setHaveItLoading(true);
    setHaveItBook(null);
    setHaveItAnswer(null);
    try {
      const metadata = isOnline() ? await fetchBookMetadata(code) : null;
      const scanned: SearchBook = metadata
        ? {
            ...metadata,
            isbn: code,
            imageLinks: metadata.thumbnail ? { thumbnail: metadata.thumbnail } : undefined,
            metadataSources: metadata.sources,
          }
        : { isbn: code, title: `ISBN ${code}`, authors: [] };
      setHaveItBook(scanned);
      setHaveItAnswer(haveIt(code, collectionBooks, scanned));
    } catch (error) {
      setHaveItError(catalogErrorMessage(error));
    } finally {
      setHaveItLoading(false);
    }
  };

  // Après connexion : ajoute le livre que le visiteur voulait ajouter.
  useEffect(() => {
    if (!user) return;
    let pending: GoogleBook | null = null;
    try {
      const raw = sessionStorage.getItem(PENDING_ADD_KEY);
      if (raw) pending = JSON.parse(raw) as GoogleBook;
      sessionStorage.removeItem(PENDING_ADD_KEY);
    } catch {
      pending = null;
    }
    if (!pending) return;
    setShowAuthModal(false);
    setAuthContext(null);
    void addToCollection(undefined, pending, user);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- une seule fois par connexion
  }, [user]);

  const handleAddSelectedBooks = async () => {
    if (!user || selectedSearchResults.length === 0) return;

    if (!requireOnline("l'ajout de livres")) {
      return;
    }

    try {
      // Récupérer les infos complètes des livres sélectionnés
      const booksToAdd = searchResults.filter(googleBook => {
        const isbn = googleBook.isbn || "";
        return isbn && selectedSearchResults.includes(isbn);
      });

      // Ajouter chaque livre à Firestore
      const promises = booksToAdd.map(async (googleBook) => {
        const enrichedBook = await enrichBookBeforeAdd(googleBook);
        const bookData = createCollectionBookDocument(enrichedBook, {
          readingStatus: "a_lire",
        });

        const docRef = doc(
          db,
          `users/${user.uid}/collection`,
          String(bookData.isbn),
        );
        await setDoc(docRef, bookData);
      });

      await Promise.all(promises);

      // Recharger la collection
      const collectionRef = collection(db, `users/${user.uid}/collection`);
      const snapshot = await getDocs(collectionRef);
      const books = snapshot.docs.map(docSnap => ({ ...docSnap.data() }) as CollectionBook);
      setCollectionBooks(books);

      // Feedback
      setAddMessage({
        text: `${selectedSearchResults.length} livre${selectedSearchResults.length > 1 ? 's' : ''} ajouté${selectedSearchResults.length > 1 ? 's' : ''} à votre collection`,
        type: "success"
      });

      // La sélection se termine ; les résultats restent, marqués « Dans votre collection ».
      setSelectedSearchResults([]);
      setResultsSelectionMode(false);
    } catch (error) {
      console.error("Erreur ajout multiple:", error);
      setAddMessage({
        text: "Erreur lors de l'ajout des livres",
        type: "error"
      });
    }
  };

  const handleDeleteAccount = async () => {
    if (!user || deleteAccountConfirmation !== "SUPPRIMER") return;

    if (!requireOnline("la suppression du compte")) {
      return;
    }

    try {
      setIsDeletingAccount(true);
      await deleteCurrentUserAccount(user);

      setAddMessage({
        text: "Votre compte a été supprimé avec succès",
        type: "success",
      });
      setDeleteAccountConfirmation("");
      setShowSettings(false);
    } catch (error) {
      console.error("Erreur lors de la suppression du compte:", error);
      const errorCode = (error as { code?: string }).code;
      setAddMessage({
        text:
          errorCode === "auth/requires-recent-login"
            ? "Pour votre sécurité, reconnectez-vous avant de supprimer votre compte."
            : "La suppression n'a pas abouti. Réessayez ou contactez le support.",
        type: "error",
      });
    } finally {
      setIsDeletingAccount(false);
    }
  };

  // Utilisation du hook de filtres
  const { availableGenres } = useBookFilters(
    collectionBooks,
    filters,
  );

  return (
    <div className="min-h-screen bg-paper font-text text-ink">
      {/* Annonces système */}
      <AnnouncementDisplay userEmail={user?.email} isAdmin={isAdmin} />

      <AppHeader
        onHome={goHome}
        isOffline={isOffline}
        signedIn={Boolean(user)}
        isAdmin={isAdmin}
        collectionCount={collectionBooks.length}
        libraryCount={userLibraries.length}
        wishCount={wishlist.length}
        onOpenWishlist={() => navigate("/envies")}
        onSignIn={() => {
          setAuthContext(null);
          setShowAuthModal(true);
        }}
        onOpenCollection={openCollection}
        onOpenLibraries={() => setShowLibraryManager(true)}
        onOpenSettings={() => setShowSettings(true)}
        onAdminShelf={() => setShowShelfImport(true)}
        onAdminAnnouncements={() => setShowAnnouncementManager(true)}
        onAdminUsers={() => setShowUserManagement(true)}
      />

      {/* Auth Message */}
      {authMessage && (
        <div className="max-w-4xl mx-auto px-2 sm:px-4 lg:px-8 pt-4">
          <div
            className={`p-3 rounded-lg text-sm font-medium text-center ${
              authMessage.type === "success"
                ? "bg-green-100 text-green-800 border border-green-200"
                : "bg-blue-100 text-blue-800 border border-blue-200"
            }`}
            role="status"
            aria-live="polite"
            aria-atomic="true"
          >
            {authMessage.text}
          </div>
        </div>
      )}

      {/* Contenu principal : accueil, recherche, fiche */}
      <main id="contenu" className={`mx-auto max-w-6xl px-4 sm:px-6 ${user && !book ? "pb-28 md:pb-16" : "pb-16"}`}>
        {location.pathname === "/envies" ? (
          user ? (
            <WishlistPage
              books={wishlist}
              loading={wishlistLoading}
              error={wishlistError}
              shareLink={shareToken ? shareUrl(shareToken) : null}
              sharing={sharing}
              onShare={() => void shareWishlist()}
              onUnshare={() => void unshareWishlist()}
              onRemove={(isbn) => void removeWishItem(isbn)}
              onMoveToCollection={(wish) => void moveWishToCollection(wish)}
              onOpen={(wish) => navigate(`/livre/${encodeURIComponent(wish.isbn)}`)}
              onSearch={goHome}
            />
          ) : (
            <EmptyState
              title="Connectez-vous pour voir vos envies"
              action={
                <Button
                  onClick={() => {
                    setAuthContext(null);
                    setShowAuthModal(true);
                  }}
                >
                  Se connecter
                </Button>
              }
            >
              Votre liste d'envies est enregistrée avec votre compte.
            </EmptyState>
          )
        ) : collectionMatch ? (
          !authStateResolved ? (
            <p className="py-16 text-center font-ui text-sm text-ink-3" role="status">
              Chargement de votre collection…
            </p>
          ) : !user ? (
            <EmptyState
              title="Connectez-vous pour voir votre collection"
              action={
                <Button
                  onClick={() => {
                    setAuthContext(null);
                    setShowAuthModal(true);
                  }}
                >
                  Se connecter
                </Button>
              }
            >
              Votre collection est enregistrée avec votre compte : retrouvez-la sur tous vos appareils.
            </EmptyState>
          ) : ownedIsbn ? (
            ownedBook ? (
              <OwnedBook
                book={ownedBook}
                libraries={userLibraries}
                onBack={() => {
                  if ((location.state as { fromList?: boolean } | null)?.fromList) navigate(-1);
                  else navigate("/collection");
                }}
                onStatusChange={(status) => handleStatusChange(ownedBook.isbn, status)}
                onTypeChange={(type) => handleTypeChange(ownedBook.isbn, type)}
                onToggleFavorite={() => void handleFavoriteToggle(ownedBook.isbn)}
                onLibraryToggle={(libraryId) => handleLibraryToggle(ownedBook.isbn, libraryId)}
                onEdit={() => handleEditBook(ownedBook)}
                onRemove={() => setBookPendingRemoval(ownedBook)}
                onUpdateCover={(cover) => updateBookCover(ownedBook.isbn, cover)}
                onLend={(to) => void handleLend(ownedBook.isbn, to)}
              />
            ) : (
              <EmptyState
                title="Livre introuvable dans votre collection"
                action={
                  <Button variant="secondary" onClick={() => navigate("/collection")}>
                    Retour à la collection
                  </Button>
                }
              >
                Il a peut-être été retiré, ou la collection est encore en train de se charger.
              </EmptyState>
            )
          ) : (
            <CollectionPage
              books={collectionBooks}
              libraries={userLibraries}
              filters={filters}
              onFiltersChange={setFilters}
              genres={availableGenres}
              query={collectionSearchQuery}
              onQueryChange={setCollectionSearchQuery}
              libraryView={selectedLibraryView}
              onLibraryViewChange={setSelectedLibraryView}
              selectionMode={selectionMode}
              onSelectionModeChange={(active) => {
                setSelectionMode(active);
                if (!active) setSelectedBooks([]);
              }}
              selected={selectedBooks}
              onSelectedChange={setSelectedBooks}
              onOpenBook={(item) =>
                navigate(`/collection/${encodeURIComponent(item.isbn)}`, { state: { fromList: true } })
              }
              onBulkDelete={() => setShowBulkDeleteModal(true)}
              onBulkLibraries={() => setShowBulkLibraryModal(true)}
              onExportCsv={(libraryId) => exportCollectionToCSV(libraryId)}
              onExportPdf={(libraryId) => exportCollectionToPDF(libraryId)}
              onScan={() => setShowScanModeModal(true)}
              onSearchCatalog={(text) => {
                goHome();
                if (text) void handleTextSearch(text);
              }}
              onManageLibraries={() => setShowLibraryManager(true)}
            />
          )
        ) : book ? (
          <BookDetail
            book={book}
            backLabel={cameFromResults ? "Résultats" : "Accueil"}
            onBack={leaveBook}
            owned={Boolean(book.isbn && existingIsbnsSet.has(book.isbn))}
            ownedStatus={collectionBooks.find((item) => item.isbn === book.isbn)?.readingStatus}
            ownedIsRead={collectionBooks.find((item) => item.isbn === book.isbn)?.isRead}
            onStatusChange={
              user && book.isbn ? (status) => handleStatusChange(book.isbn as string, status) : undefined
            }
            onAdd={requestAddBook}
            adding={addingToCollection}
            wished={Boolean(book.isbn && wishIsbns.has(book.isbn))}
            onToggleWish={book.isbn ? () => void toggleWish(book) : undefined}
            onOpenCollection={() => {
              if (book.isbn) navigate(`/collection/${encodeURIComponent(book.isbn)}`);
              else openCollection();
            }}
          />
        ) : bookLookup === "loading" ? (
          <div className="mx-auto grid max-w-3xl justify-items-center gap-4 py-16" role="status">
            <div className="aspect-[2/3] w-40 animate-pulse rounded-[3px_6px_6px_3px] bg-rule" />
            <p className="font-ui text-sm text-ink-3">Recherche du livre dans les catalogues…</p>
          </div>
        ) : bookLookup === "notfound" || bookLookup === "error" ? (
          <EmptyState
            title={bookLookup === "notfound" ? "Livre introuvable" : "Fiche indisponible"}
            action={
              <Button variant="secondary" onClick={goHome}>
                Retour à l'accueil
              </Button>
            }
          >
            {bookLookup === "notfound"
              ? "Aucun catalogue ne connaît cet ISBN. Vous pouvez chercher par titre ou ajouter le livre à la main."
              : bookLookupError}
          </EmptyState>
        ) : scanning ? (
          <div className="mx-auto max-w-2xl pt-6">
            <Suspense
              fallback={
                <p className="py-16 text-center font-ui text-sm text-ink-3" role="status">
                  Ouverture de la caméra…
                </p>
              }
            >
              <ISBNScanner
                mode={scanMode === "batch" ? "batch" : "single"}
                onDetected={
                  scanMode === "single" ? handleDetected : scanMode === "check" ? handleCheckDetected : undefined
                }
                onBulkScanComplete={scanMode === "batch" ? handleBulkScanComplete : undefined}
                onClose={() => setScanning(false)}
                existingIsbns={existingIsbnsSet}
              />
            </Suspense>
          </div>
        ) : showSearchResults ? (
          <div className="mx-auto max-w-2xl pt-5">
            <SearchBox
              initialQuery={lastSearchQuery}
              onSearchText={(query) => {
                setResultsSelectionMode(false);
                setSelectedSearchResults([]);
                void handleTextSearch(query);
              }}
              onSearchIsbn={(isbn) => navigate(`/livre/${isbn}`, { state: { fromResults: true } })}
              onScan={() => setShowScanModeModal(true)}
              loading={isSearching}
              disabled={isOffline}
            />
            <SearchResults
              query={lastSearchQuery}
              results={searchResults}
              visibleCount={visibleResults}
              onShowMore={() => setVisibleResults((count) => count + 10)}
              loading={isSearching}
              error={searchError}
              onRetry={() => void handleTextSearch(lastSearchQuery)}
              onOpen={openSearchBook}
              ownedIsbns={existingIsbnsSet}
              canSelect={Boolean(user)}
              selectionMode={resultsSelectionMode}
              onSelectionModeChange={(active) => {
                setResultsSelectionMode(active);
                if (!active) setSelectedSearchResults([]);
              }}
              selected={selectedSearchResults}
              onToggle={(isbn) =>
                setSelectedSearchResults((previous) =>
                  previous.includes(isbn) ? previous.filter((id) => id !== isbn) : [...previous, isbn],
                )
              }
              onSelectMany={(isbns) => setSelectedSearchResults(isbns)}
              onAddSelected={handleAddSelectedBooks}
            />
          </div>
        ) : (
          <HomeIntro
            signedIn={Boolean(user)}
            displayName={user?.displayName}
            disabled={isOffline}
            onScan={() => setShowScanModeModal(true)}
            onManualAdd={openManualAdd}
            onExample={(query) => void handleTextSearch(query)}
            collectionCount={collectionBooks.length}
            onOpenCollection={openCollection}
            search={
              <SearchBox
                onSearchText={(query) => void handleTextSearch(query)}
                onSearchIsbn={(isbn) => navigate(`/livre/${isbn}`)}
                onScan={() => setShowScanModeModal(true)}
                loading={isSearching}
                disabled={isOffline}
              />
            }
          />
        )}
      </main>

      {/* Connexion (au bon moment : livre rappelé, ajout automatique ensuite) */}
      {showAuthModal && (
        <AuthDialog
          open
          context={authContext}
          onClose={() => {
            try {
              sessionStorage.removeItem(PENDING_ADD_KEY);
            } catch {
              // Rien à faire.
            }
            closeAuthModal();
          }}
          onLogin={() => setShowAuthModal(false)}
        />
      )}

      {/* Manual Add Modal */}
      {showManualAdd && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 md:p-4 max-md:p-0">
          <div
            ref={manualAddModalRef}
            className="kodeks-modal relative max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl md:max-h-[90vh] max-md:h-full max-md:max-h-full max-md:rounded-none"
            role="dialog"
            aria-modal="true"
            aria-labelledby="manual-add-title"
          >
            <div className="sticky top-0 z-10 flex items-center justify-between border-b bg-white/95 p-4 backdrop-blur md:p-6">
              <h2
                id="manual-add-title"
                className="text-2xl font-bold text-gray-900"
              >
                <PencilSimple size={16} weight="regular" aria-hidden="true" /> Ajouter un livre
                manuellement
              </h2>
              <button
                onClick={closeManualAdd}
                className="p-2 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-700 hover:text-gray-900 transition-all cursor-pointer"
                aria-label="Fermer la fenêtre d'ajout manuel"
                title="Fermer"
              >
                <X size={24} weight="bold" aria-hidden="true" />
              </button>
            </div>

            <div className="p-4 md:p-6">
              {!user && (
                <div className="mb-6 rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900">
                  <p className="font-semibold">Connexion nécessaire pour enregistrer</p>
                  <p className="mt-1">
                    Vous pouvez préparer la fiche maintenant. Votre saisie sera
                    conservée pendant la connexion.
                  </p>
                  <button
                    type="button"
                    onClick={authenticateBeforeManualAdd}
                    className="mt-3 rounded-md bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700"
                  >
                    Se connecter
                  </button>
                </div>
              )}
              <div className="grid grid-cols-1 gap-6 md:grid-cols-[minmax(0,1.2fr)_minmax(260px,0.8fr)]">
                {/* Colonne gauche - Informations */}
                <div className="kodeks-panel space-y-4 p-4 md:p-5">
                  <div>
                    <label
                      htmlFor="manual-title"
                      className="block text-sm font-medium text-gray-700 mb-2"
                    >
                      Titre * (obligatoire)
                    </label>
                    <input
                      id="manual-title"
                      type="text"
                      value={manualBook.title}
                      onChange={(e) =>
                        setManualBook((prev) => ({
                          ...prev,
                          title: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                      placeholder="Titre du livre"
                      aria-invalid={manualFormError ? "true" : undefined}
                      aria-describedby={manualFormError ? "manual-title-error" : undefined}
                    />
                    {manualFormError && (
                      <p
                        id="manual-title-error"
                        role="alert"
                        className="mt-2 text-sm font-medium text-red-700"
                      >
                        {manualFormError}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="manual-authors"
                      className="block text-sm font-medium text-gray-700 mb-2"
                    >
                      Auteur(s) (séparés par des virgules)
                    </label>
                    <input
                      id="manual-authors"
                      type="text"
                      value={manualBook.authors}
                      onChange={(e) =>
                        setManualBook((prev) => ({
                          ...prev,
                          authors: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                      placeholder="Auteur 1, Auteur 2"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="manual-publisher"
                      className="block text-sm font-medium text-gray-700 mb-2"
                    >
                      Éditeur
                    </label>
                    <input
                      id="manual-publisher"
                      type="text"
                      value={manualBook.publisher}
                      onChange={(e) =>
                        setManualBook((prev) => ({
                          ...prev,
                          publisher: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                      placeholder="Nom de l'éditeur"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="manual-published-date"
                        className="block text-sm font-medium text-gray-700 mb-2"
                      >
                        Année
                      </label>
                      <input
                        id="manual-published-date"
                        type="text"
                        value={manualBook.publishedDate}
                        onChange={(e) =>
                          setManualBook((prev) => ({
                            ...prev,
                            publishedDate: e.target.value,
                          }))
                        }
                        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                        placeholder="2024"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="manual-page-count"
                        className="block text-sm font-medium text-gray-700 mb-2"
                      >
                        Pages
                      </label>
                      <input
                        id="manual-page-count"
                        type="number"
                        value={manualBook.pageCount}
                        onChange={(e) =>
                          setManualBook((prev) => ({
                            ...prev,
                            pageCount: e.target.value,
                          }))
                        }
                        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                        placeholder="250"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="manual-description"
                      className="block text-sm font-medium text-gray-700 mb-2"
                    >
                      Description
                    </label>
                    <textarea
                      id="manual-description"
                      value={manualBook.description}
                      onChange={(e) =>
                        setManualBook((prev) => ({
                          ...prev,
                          description: e.target.value,
                        }))
                      }
                      rows={4}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                      placeholder="Résumé du livre..."
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="manual-reading-status"
                        className="mb-2 block text-sm font-medium text-gray-700"
                      >
                        Statut de lecture
                      </label>
                      <ReadingStatusField
                        id="manual-reading-status"
                        value={manualBook.readingStatus}
                        onChange={(readingStatus) =>
                          setManualBook((previous) => ({
                            ...previous,
                            readingStatus,
                          }))
                        }
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="manual-book-type"
                        className="mb-2 block text-sm font-medium text-gray-700"
                      >
                        Type de livre
                      </label>
                      <BookTypeField
                        id="manual-book-type"
                        value={manualBook.bookType}
                        onChange={(bookType) =>
                          setManualBook((previous) => ({
                            ...previous,
                            bookType,
                          }))
                        }
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="manual-genre"
                      className="mb-2 block text-sm font-medium text-gray-700"
                    >
                      <Tag size={16} weight="regular" className="mr-2 inline" />
                      Genre principal
                    </label>
                    <GenreSelector
                      id="manual-genre"
                      value={manualBook.genre}
                      onChange={(genre) =>
                        setManualBook((previous) => ({ ...previous, genre }))
                      }
                      usedGenres={availableGenres}
                    />
                  </div>
                </div>

                {/* Colonne droite - Couverture */}
                <div className="kodeks-panel h-fit space-y-4 p-4 md:sticky md:top-24 md:p-5">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Couverture personnalisée
                    </label>
                    <div className="border-2 border-dashed border-gray-300 rounded-lg p-4 text-center">
                      {manualBook.customCoverUrl ? (
                        <div className="relative">
                          <img
                            src={manualBook.customCoverUrl}
                            alt="Aperçu couverture"
                            className="w-32 h-48 object-cover mx-auto rounded"
                          />
                          <button
                            onClick={() =>
                              setManualBook((prev) => ({
                                ...prev,
                                customCoverUrl: "",
                              }))
                            }
                            className="absolute top-2 right-2 bg-red-500 text-white rounded-full w-6 h-6 flex items-center justify-center text-xs hover:bg-red-600"
                            aria-label="Supprimer la couverture"
                          >
                            <X size={16} />
                          </button>
                        </div>
                      ) : (
                        <div>
                          <div className="text-gray-400 mb-2">
                            <Books size={64} weight="regular" />
                          </div>
                          <p className="text-gray-600 text-sm mb-3">
                            Aucune couverture
                          </p>
                        </div>
                      )}

                      <label className="inline-block px-4 py-2 bg-purple-600 text-white rounded-md hover:bg-purple-700 cursor-pointer transition-colors">
                        {manualBook.customCoverUrl ? "Changer" : "Ajouter"} une
                        image
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleManualCoverUpload}
                          className="hidden"
                        />
                      </label>
                      <p className="mt-3 text-xs text-gray-500">
                        L'image est optimisée automatiquement puis synchronisée avec ce livre.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="sticky bottom-0 -mx-4 mt-6 flex justify-end gap-3 border-t bg-white/95 px-4 py-4 backdrop-blur md:-mx-6 md:px-6">
                <button
                  onClick={closeManualAdd}
                  className="px-6 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-md hover:bg-gray-200 transition-colors cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  onClick={user ? handleManualBookSubmit : authenticateBeforeManualAdd}
                  className="px-6 py-2 text-sm font-medium text-white bg-purple-600 rounded-md hover:bg-purple-700 transition-colors cursor-pointer"
                >
                  {user ? "Créer le livre" : "Se connecter pour continuer"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Book Modal */}
      {bookToEdit && (
        <EditBookModal
          book={bookToEdit}
          isOpen={showEditModal}
          onClose={() => {
            setShowEditModal(false);
            setBookToEdit(null);
          }}
          onSave={handleSaveEditedBook}
          userLibraries={userLibraries}
          availableGenres={availableGenres}
          onCreateLibrary={createUserLibrary}
        />
      )}

      {/* Library Manager Modal */}
      <LibraryManager
        libraries={userLibraries}
        bookCounts={Object.fromEntries(
          userLibraries.map((library) => [
            library.id,
            collectionBooks.filter((item) =>
              item.libraries?.includes(library.id),
            ).length,
          ]),
        )}
        onCreateLibrary={createUserLibrary}
        onUpdateLibrary={updateUserLibrary}
        onDeleteLibrary={deleteUserLibrary}
        isOpen={showLibraryManager}
        onClose={() => setShowLibraryManager(false)}
      />

      {/* Announcement Manager Modal */}
      {showAnnouncementManager && (
        <Suspense fallback={null}>
          <AnnouncementManager
            isOpen
            onClose={() => setShowAnnouncementManager(false)}
          />
        </Suspense>
      )}

      {/* Admin-only shelf photo import */}
      {showShelfImport && user && isAdmin && (
        <Suspense fallback={null}>
          <ShelfImportModal
            isOpen
            user={user}
            existingBooks={collectionBooks}
            userLibraries={userLibraries}
            onClose={() => setShowShelfImport(false)}
            onConfirm={handleShelfImportConfirm}
          />
        </Suspense>
      )}

      {/* User Management Modal */}
      {showUserManagement && (
        <div
          ref={userManagementModalRef}
          className="fixed inset-0 bg-white z-50 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="user-management-title"
        >
          <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between z-10">
            <h2
              id="user-management-title"
              className="text-xl font-bold text-gray-900"
            >
              Gestion des Utilisateurs
            </h2>
            <button
              onClick={closeUserManagementModal}
              className="p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors cursor-pointer"
              aria-label="Fermer la fenêtre de gestion des utilisateurs"
              title="Fermer"
            >
              <X size={24} weight="bold" aria-hidden="true" />
            </button>
          </div>
          <Suspense
            fallback={<p className="p-6 text-gray-600">Chargement…</p>}
          >
            <UserManagement />
          </Suspense>
        </div>
      )}

      {/* Post-Scan Confirmation Modal */}
      {showPostScanConfirm && scannedBookData && (
        <PostScanConfirm
          isbn={scannedBookData.isbn}
          title={scannedBookData.title}
          authors={scannedBookData.authors}
          publisher={scannedBookData.publisher}
          publishedDate={scannedBookData.publishedDate}
          description={scannedBookData.description}
          pageCount={scannedBookData.pageCount}
          coverUrl={scannedBookData.coverUrl}
          onConfirm={handlePostScanConfirm}
          onCancel={handlePostScanCancel}
          userLibraries={userLibraries}
          selectedLibraries={selectedLibrariesForAdd}
          onLibrarySelectionChange={setSelectedLibrariesForAdd}
        />
      )}

      {/* Bulk Add Confirmation Modal */}
      <BulkAddConfirmModal
        isbns={bulkScannedIsbns}
        isOpen={showBulkConfirmModal}
        onConfirm={handleBulkAddConfirm}
        onCancel={handleBulkAddCancel}
        userLibraries={userLibraries}
      />

      {/* Scan Mode Selector Modal */}
      <ScanChoiceDialog
        open={showScanModeModal}
        onClose={() => setShowScanModeModal(false)}
        onChoose={(mode) => {
          setShowScanModeModal(false);
          // Laisser la fenêtre se fermer avant d'ouvrir la caméra.
          window.setTimeout(() => handleScanModeSelect(mode), 150);
        }}
      />
      <HaveItDialog<CollectionBook>
        open={haveItOpen}
        onClose={() => setHaveItOpen(false)}
        loading={haveItLoading}
        error={haveItError}
        scanned={haveItBook}
        answer={haveItAnswer}
        wished={Boolean(haveItBook?.isbn && wishIsbns.has(haveItBook.isbn))}
        onScanAgain={() => {
          setHaveItOpen(false);
          window.setTimeout(() => handleScanModeSelect("check"), 150);
        }}
        onOpenOwned={(isbn) => {
          setHaveItOpen(false);
          navigate(`/collection/${encodeURIComponent(isbn)}`);
        }}
        onAdd={() => {
          if (!haveItBook) return;
          setHaveItOpen(false);
          void addToCollection(undefined, haveItBook);
        }}
        onWish={() => haveItBook && void toggleWish(haveItBook)}
      />

      {/* Bulk Delete Confirmation Modal */}
      {showBulkDeleteModal && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/50 p-4">
          <div
            ref={bulkDeleteModalRef}
            className="bg-white rounded-lg shadow-xl max-w-md w-full p-6"
            role="dialog"
            aria-modal="true"
            aria-labelledby="bulk-delete-title"
          >
            <div className="flex items-start gap-4 mb-6">
              <div className="flex-shrink-0 w-12 h-12 rounded-full bg-red-100 flex items-center justify-center" aria-hidden="true">
                <Warning size={24} weight="bold" className="text-red-600" />
              </div>
              <div className="flex-1">
                <h2
                  id="bulk-delete-title"
                  className="text-xl font-bold text-red-600 mb-2"
                >
                  Supprimer définitivement ?
                </h2>
                <p className="text-gray-700">
                  Vous êtes sur le point de supprimer{" "}
                  <strong className="text-red-600">
                    {selectedBooks.length}
                  </strong>{" "}
                  livre
                  {selectedBooks.length > 1 ? "s" : ""} de votre collection.
                </p>
                <p className="text-sm font-semibold text-red-600 mt-2">
                  Cette action est irréversible et ne peut pas être annulée.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-3">
              <button
                onClick={closeBulkDeleteModal}
                className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors cursor-pointer"
                aria-label="Annuler la suppression"
              >
                Annuler
              </button>
              <button
                aria-label={`Supprimer définitivement ${selectedBooks.length} livre${selectedBooks.length > 1 ? 's' : ''}`}
                onClick={async () => {
                  try {
                    if (!user) return;

                    // Supprimer tous les livres sélectionnés
                    await Promise.all(
                      selectedBooks.map((isbn) =>
                        deleteDoc(
                          doc(db, `users/${user.uid}/collection`, isbn),
                        ),
                      ),
                    );

                    // Recharger la collection
                    const collectionRef = collection(
                      db,
                      `users/${user.uid}/collection`,
                    );
                    const snapshot = await getDocs(collectionRef);
                    const books = snapshot.docs.map(
                      (docSnap) => ({ ...docSnap.data() }) as CollectionBook,
                    );
                    setCollectionBooks(books);

                    // Feedback
                    setAddMessage({
                      text: `${selectedBooks.length} livre${
                        selectedBooks.length > 1 ? "s" : ""
                      } supprimé${
                        selectedBooks.length > 1 ? "s" : ""
                      } avec succès`,
                      type: "success",
                    });

                    // Réinitialiser
                    setSelectedBooks([]);
                    setSelectionMode(false);
                    setShowBulkDeleteModal(false);
                  } catch (error) {
                    console.error(
                      "Erreur lors de la suppression groupée:",
                      error,
                    );
                    setAddMessage({
                      text: "Erreur lors de la suppression des livres",
                      type: "error",
                    });
                  }
                }}
                className="px-4 py-2 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 transition-colors cursor-pointer flex items-center gap-2"
              >
                <Trash size={16} weight="bold" aria-hidden="true" />
                Supprimer {selectedBooks.length} livre
                {selectedBooks.length > 1 ? "s" : ""}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Add to Libraries Modal */}
      {showBulkLibraryModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div
            className="bg-white rounded-lg shadow-xl max-w-md w-full p-6"
            role="dialog"
            aria-modal="true"
            aria-labelledby="bulk-library-title"
          >
            <h2
              id="bulk-library-title"
              className="text-xl font-bold text-gray-900 mb-4"
            >
              Ajouter à une ou plusieurs bibliothèques
            </h2>

            <p className="text-sm text-gray-600 mb-4" role="status">
              {selectedBooks.length} livre{selectedBooks.length > 1 ? "s" : ""}{" "}
              sélectionné{selectedBooks.length > 1 ? "s" : ""}
            </p>

            <div className="mb-6">
              <LibrarySelector
                libraries={userLibraries}
                selectedLibraries={bulkLibrarySelection}
                onSelectionChange={setBulkLibrarySelection}
                title="Sélectionnez les bibliothèques"
                emptyMessage="Aucune bibliothèque disponible"
              />
            </div>

            <div className="flex justify-end gap-3">
              <button
                onClick={() => {
                  setShowBulkLibraryModal(false);
                  setBulkLibrarySelection([]);
                }}
                className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors cursor-pointer"
                aria-label="Annuler et fermer"
              >
                Annuler
              </button>
              <button
                onClick={handleBulkAddToLibraries}
                disabled={bulkLibrarySelection.length === 0}
                className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors cursor-pointer"
                aria-label={`Ajouter ${selectedBooks.length} livre${selectedBooks.length > 1 ? 's' : ''} à ${bulkLibrarySelection.length} bibliothèque${bulkLibrarySelection.length > 1 ? 's' : ''}`}
              >
                Ajouter à {bulkLibrarySelection.length} bibliothèque
                {bulkLibrarySelection.length > 1 ? "s" : ""}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Réglages : apparence, compte (déconnexion confirmée, suppression), application */}
      {showSettings && user && (
        <SettingsDialog
          open
          onClose={closeSettingsModal}
          displayName={user.displayName}
          email={user.email}
          onSignOut={() => signOut(auth)}
          deleteConfirmation={deleteAccountConfirmation}
          onDeleteConfirmationChange={setDeleteAccountConfirmation}
          deleting={isDeletingAccount}
          onDeleteAccount={handleDeleteAccount}
        />
      )}

      {/* Onglet « Plus » */}
      {user && (
        <MoreSheet
          open={showMore}
          onClose={() => setShowMore(false)}
          isAdmin={isAdmin}
          libraryCount={userLibraries.length}
          wishCount={wishlist.length}
          onWishlist={() => navigate("/envies")}
          onLibraries={() => setShowLibraryManager(true)}
          onSettings={() => setShowSettings(true)}
          onAdminShelf={() => setShowShelfImport(true)}
          onAdminAnnouncements={() => setShowAnnouncementManager(true)}
          onAdminUsers={() => setShowUserManagement(true)}
        />
      )}

      {/* Barre d'onglets du bas (téléphone, compte connecté ; masquée sur une fiche) */}
      {user && !book && (
        <BottomTabs
          active={
            (showCollectionModal ? "collection" : showMore ? "more" : scanning || showScanModeModal ? "scan" : "home") as TabKey
          }
          collectionCount={collectionBooks.length}
          onSelect={(tab) => {
            if (tab === "home") {
              setShowMore(false);
              goHome();
            } else if (tab === "scan") {
              setShowScanModeModal(true);
            } else if (tab === "collection") {
              if (location.pathname !== "/collection") navigate("/collection");
            } else {
              setShowMore(true);
            }
          }}
        />
      )}

      <ConfirmDialog
        isOpen={bookPendingRemoval !== null}
        title="Retirer ce livre de la collection ?"
        description={
          bookPendingRemoval
            ? `« ${bookPendingRemoval.title} » sera retiré de votre collection.`
            : ""
        }
        confirmLabel="Retirer le livre"
        onCancel={() => setBookPendingRemoval(null)}
        onConfirm={async () => {
          if (!bookPendingRemoval) return;
          await removeFromCollection(bookPendingRemoval.isbn);
          setSelectedBook(null);
          setBookPendingRemoval(null);
          if (ownedIsbn) navigate("/collection", { replace: true });
        }}
      />

      {/* PWA Install Prompt */}
      <PWAInstallPrompt />

      {/* Scroll to Top Button */}
      <ScrollToTop />

      {/* Toast Notification */}
      <Toast
        message={addMessage?.text || ""}
        type={addMessage?.type || "info"}
        isVisible={!!addMessage}
        onClose={() => setAddMessage(null)}
      />

      {/* Footer */}
      <Footer />
    </div>
  );
}

export default App;
