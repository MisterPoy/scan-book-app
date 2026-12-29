import {
  useEffect,
  useState,
  lazy,
  Suspense,
  useRef,
  useMemo,
  useCallback,
} from "react";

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
import { EMPTY_FILTERS, type FilterState } from "./types/filters";
import LibrariesDialog from "./features/libraries/LibrariesDialog";
import AnnouncementDisplay from "./components/AnnouncementDisplay";
import PWAInstallPrompt from "./components/PWAInstallPrompt";
import BulkAddConfirmModal from "./components/BulkAddConfirmModal";
import ScrollToTop from "./components/ScrollToTop";
import UpdateNotice from "./components/UpdateNotice";
import ExportDialog from "./features/collection/ExportDialog";
import { LIBRARY_ICONS, nextLibraryColor } from "./features/libraries/libraryPalette";
import { preferSeriesView } from "./features/collection/collectionPrefs";
import { groupSeries, seriesInfo } from "./utils/collectionView";
import { simplifyStatus } from "./utils/readingStatus";
import { createCollectionPdf } from "./utils/collectionPdf";
import { setCoverPersister } from "./utils/coverResolver";
import { Illustration, SceneOffline } from "./illustrations/scenes";
import PageBackdrop, { type BackdropPage } from "./illustrations/PageBackdrop";
import Toast from "./components/Toast";
import Footer from "./components/Footer";
import { useBookFilters } from "./hooks/useBookFilters";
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
import BookFormDialog from "./features/books/BookFormDialog";
import PostScanDialog from "./features/scan/PostScanDialog";
import Dialog from "./components/ui/Dialog";
import { EMPTY_BOOK_FORM, fieldsToForm, formToFields, type BookFormValues } from "./utils/bookForm";
import { EmptyState, Notice } from "./components/ui/Display";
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
import { daysSince, haveIt, isLoanOverdue, LOAN_REMINDER_CHOICES, type HaveItAnswer, type Loan } from "./utils/shelfChecks";
import Button from "./components/ui/Button";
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
  lookupSeries,
  lookupSeriesTotals,
  searchCatalog,
  SERIES_LOOKUP_BATCH,
  SERIES_TOTAL_BATCH,
} from "./services/catalogApi";
import { booksNeedingSeries, seriesNeedingTotal, seriesPatch, totalPatch } from "./utils/seriesCompletion";
import type { SeriesCheckState } from "./features/collection/CollectionPage";
import ConfirmDialog from "./components/ConfirmDialog";
import { deleteCurrentUserAccount } from "./services/accountDeletion";
import { createCollectionBookDocument } from "./utils/collectionBookDocument";
import {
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
  /** Série trouvée automatiquement : source et date de la vérification. */
  seriesSource?: string;
  seriesCheckedAt?: string;
  /** Nombre total de tomes de la série (Wikidata) et date de cette vérification. */
  seriesTotal?: number;
  seriesTotalCheckedAt?: string;
}

const getIsOnline = () =>
  typeof navigator !== "undefined" ? navigator.onLine : true;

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

const EMPTY_MANUAL_BOOK: BookFormValues = EMPTY_BOOK_FORM;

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
  // Aller à la liste de la collection, d'où que l'on soit : depuis la fiche
  // d'un livre ouverte depuis la liste, on y revient à l'endroit quitté ;
  // déjà sur la liste, on remonte en haut.
  const openCollection = () => {
    if (location.pathname === "/collection") {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (ownedIsbn && (location.state as { fromList?: boolean } | null)?.fromList) {
      navigate(-1);
      return;
    }
    navigate("/collection");
  };
  const [scanning, setScanning] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authStateResolved, setAuthStateResolved] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [collectionBooks, setCollectionBooks] = useState<CollectionBook[]>([]);
  const [seriesCheck, setSeriesCheck] = useState<SeriesCheckState>({ status: "idle" });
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
  const [manualBook, setManualBook] = useState<BookFormValues>({ ...EMPTY_MANUAL_BOOK });
  const [resumeManualAddAfterAuth, setResumeManualAddAfterAuth] =
    useState(false);
  const [selectedSearchResults, setSelectedSearchResults] = useState<string[]>([]);
  const [showEditModal, setShowEditModal] = useState(false);
  const [bookToEdit, setBookToEdit] = useState<CollectionBook | null>(null);
  const [editValues, setEditValues] = useState<BookFormValues>(EMPTY_BOOK_FORM);
  const [manualSaving, setManualSaving] = useState(false);
  const [filters, setFilters] = useState<FilterState>(EMPTY_FILTERS);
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

  // Couverture trouvée sur l'appareil pour un livre de la collection qui
  // n'en avait pas : on l'enregistre dans le livre, une fois pour toutes
  // (elle suit alors le compte sur tous les appareils).
  const collectionBooksRef = useRef(collectionBooks);
  useEffect(() => {
    collectionBooksRef.current = collectionBooks;
  }, [collectionBooks]);
  const userId = user?.uid;
  useEffect(() => {
    if (!userId) return;
    setCoverPersister((isbn, url) => {
      const owned = collectionBooksRef.current.find((item) => item.isbn === isbn);
      if (!owned || owned.customCoverUrl || !/^https:\/\//.test(url)) return false;
      updateDoc(doc(db, `users/${userId}/collection`, isbn), { customCoverUrl: url })
        .then(() =>
          setCollectionBooks((books) =>
            books.map((item) => (item.isbn === isbn ? { ...item, customCoverUrl: url } : item)),
          ),
        )
        .catch((err) => console.warn("Couverture non enregistrée :", err));
      return true;
    });
    return () => setCoverPersister(null);
  }, [userId]);

  const closeAuthModal = () => {
    setShowAuthModal(false);
    setAuthContext(null);
  };

  const closeManualAdd = () => {
    setShowManualAdd(false);
    setManualBook({ ...EMPTY_MANUAL_BOOK });
    setResumeManualAddAfterAuth(false);
  };

  const openManualAdd = () => {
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
      text: `Vous êtes hors ligne : ${action} nécessite une connexion.`,
      type: "warning",
    });
  };

  const showCatalogLimitMessage = (text: string) => {
    setAddMessage({ text, type: "warning" });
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
        text: "Connexion rétablie, vous êtes de nouveau en ligne.",
        type: "success",
      });
    };
    const handleOffline = () => {
      setIsOffline(true);
      setAddMessage({
        text: "Vous êtes hors ligne : votre collection reste consultable ; les ajouts et modifications demandent une connexion.",
        type: "warning",
      });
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
  const [showExport, setShowExport] = useState(false);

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
        text: "Hors ligne : la fiche du livre n'est pas disponible. Vous pouvez l'ajouter à la main.",
        type: "warning",
      });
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

  // Ajout à la main : un visiteur se connecte d'abord (sa saisie est gardée).
  const submitManualBook = async (values: BookFormValues) => {
    if (!user) {
      authenticateBeforeManualAdd();
      return;
    }
    setManualSaving(true);
    try {
      const fields = formToFields(values);
      await addToCollection(
        values.libraries.length ? values.libraries : undefined,
        { ...fields, isbn: `manual_${crypto.randomUUID()}` },
        user,
      );
      closeManualAdd();
    } finally {
      setManualSaving(false);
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
          text: "Hors ligne : impossible de charger la collection.",
          type: "error",
        });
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
          text: "Hors ligne : impossible de charger les bibliothèques.",
          type: "error",
        });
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

  // Création rapide au moment d'un ajout (scan d'un livre, d'une pile,
  // photo d'étagère) : nom seul, couleur libre suivante, icône par défaut.
  const quickCreateLibrary = (name: string) =>
    createUserLibrary({
      name,
      color: nextLibraryColor(userLibraries.map((library) => library.color)),
      icon: LIBRARY_ICONS[0],
    });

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
      // Elle ne filtre plus rien : sinon la collection resterait vide.
      setSelectedLibraryView((current) => (current === libraryId ? null : current));
      setFilters((current) => ({ ...current, libraries: current.libraries.filter((id) => id !== libraryId) }));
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
        await updateBookInFirestore(updatedBook, { refresh: false });
      }
      if (booksToUpdate.length) await fetchCollection(user.uid);
    } catch (err) {
      console.error("Erreur suppression bibliothèque:", err);
      throw err; // La fenêtre des bibliothèques affiche l'erreur.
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

  /**
   * Enregistre un livre modifié ; renvoie faux si l'enregistrement a échoué.
   * `refresh: false` pour une série de livres : la collection entière est
   * relue une seule fois à la fin (lectures Firestore comptées).
   */
  const updateBookInFirestore = async (
    updatedBook: CollectionBook,
    { refresh = true }: { refresh?: boolean } = {},
  ): Promise<boolean> => {
    if (!user) return false;

    // Affiché tout de suite : un second geste rapproché (cœur puis statut, deux
    // bibliothèques de suite) part du livre à jour et n'efface pas le premier.
    setCollectionBooks((books) => books.map((item) => (item.isbn === updatedBook.isbn ? updatedBook : item)));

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

      // Toute la fiche est réécrite : on part du livre complet pour ne rien
      // perdre (prêt, coup de cœur, date de lecture, série, tome…). Avant le
      // 02/12/2026, une liste fixe de champs effaçait silencieusement le prêt
      // et d'autres informations à chaque modification.
      const cleanedBook = cleanObject({
        ...updatedBook,
        authors: updatedBook.authors || [],
        updatedAt: new Date().toISOString(),
        readingStatus:
          updatedBook.readingStatus || (updatedBook.isRead ? "lu" : "a_lire"),
        bookType: updatedBook.bookType || "physique",
      });

      await setDoc(ref, cleanedBook);

      // Mettre à jour les états locaux
      if (refresh) fetchCollection(user.uid);
      if (selectedBook && selectedBook.isbn === updatedBook.isbn) {
        setSelectedBook(updatedBook);
      }
      return true;
    } catch (err) {
      console.error("Erreur mise à jour livre:", err);
      // Revenir à ce qui est vraiment enregistré, et le dire.
      fetchCollection(user.uid);
      setAddMessage({
        text: `La modification de « ${updatedBook.title} » n'a pas été enregistrée. Réessayez dans un instant.`,
        type: "error",
      });
      return false;
    }
  };

  const handleEditBook = (book: CollectionBook) => {
    setBookToEdit(book);
    setEditValues(fieldsToForm(book));
    setShowEditModal(true);
  };

  const saveEditedBook = (values: BookFormValues) => {
    if (!bookToEdit) return;
    const fields = formToFields(values);
    handleSaveEditedBook({
      ...bookToEdit,
      ...fields,
      isRead: fields.readingStatus === "lu",
      readAt: fields.readingStatus === "lu" ? bookToEdit.readAt || new Date().toISOString() : undefined,
    });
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
  // Changer d'écran (onglet, Retour, lien) ferme le scanner : il ne reste
  // pas affiché par-dessus la page demandée.
  useEffect(() => {
    setScanning(false);
  }, [location.pathname]);

  const handleScanModeSelect = (mode: ScanMode) => {
    setScanMode(mode);
    setScanning(true);
    setShowScanModeModal(false);
    window.scrollTo({ top: 0, behavior: "auto" });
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
      let failures = 0;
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

        if (!(await updateBookInFirestore(updatedBook, { refresh: false }))) failures += 1;
      }

      await fetchCollection(user.uid);
      if (failures) throw new Error(`${failures} livre(s) non rangé(s)`);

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
      return;
    }

    try {
      const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
        import("jspdf"),
        import("jspdf-autotable"),
      ]);
      const logoImg = new Image();
      logoImg.src = "/KodeksLogo.png";
      const logo = await new Promise<HTMLImageElement | null>((resolve) => {
        logoImg.onload = () => resolve(logoImg);
        logoImg.onerror = () => resolve(null);
      });
      const doc = createCollectionPdf({
        jsPDF,
        autoTable: autoTable as unknown as (doc: unknown, options: Record<string, unknown>) => void,
        books: booksToExport,
        libraries: userLibraries,
        libraryName,
        logo,
      });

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
  // Dessin de fond selon la page affichée (la liste de la collection pose le
  // sien elle-même : tour de livres, ou chariot en vue Séries).
  const backdropPage: BackdropPage | null = scanning
    ? null
    : location.pathname === "/envies"
      ? "envies"
      : ownedIsbn
        ? "fiche"
        : collectionMatch
          ? null
          : book || bookLookup !== "idle"
            ? "fiche"
            : showSearchResults
              ? "recherche"
              : "accueil";

  // Prêts : filtre de la collection, carte de l'accueil, rappel du jour.
  const [collectionOnlyLent, setCollectionOnlyLent] = useState(false);
  const homeLoans = useMemo(() => {
    const lent = collectionBooks.filter((item) => item.loan);
    const due = lent
      .filter((item) => isLoanOverdue(item.loan))
      .map((item) => ({ isbn: item.isbn, title: item.title, to: item.loan!.to, days: daysSince(item.loan!.since) }))
      .sort((a, b) => b.days - a.days);
    return { total: lent.length, due };
  }, [collectionBooks]);
  const showWholeCollection = () => {
    setFilters(EMPTY_FILTERS);
    setCollectionSearchQuery("");
    setSelectedLibraryView(null);
    setCollectionOnlyLent(false);
  };
  const openLoans = () => {
    // Tous les prêts, même si un filtre était resté actif.
    showWholeCollection();
    setCollectionOnlyLent(true);
    navigate("/collection");
  };
  useEffect(() => {
    if (!homeLoans.due.length) return;
    const today = new Date().toISOString().slice(0, 10);
    try {
      if (localStorage.getItem("kodeks-rappel-prets") === today) return;
      localStorage.setItem("kodeks-rappel-prets", today);
    } catch {
      return;
    }
    const first = homeLoans.due[0];
    setAddMessage({
      text:
        homeLoans.due.length === 1
          ? `Rappel : « ${first.title} » est prêté à ${first.to} depuis ${first.days} jours.`
          : `Rappel : ${homeLoans.due.length} livres prêtés sont à récupérer (dont « ${first.title} », chez ${first.to}).`,
      type: "info",
    });
  }, [homeLoans]);

  // Accueil d'un lecteur connecté : lectures en cours et derniers ajouts.
  const homeRecent = useMemo(
    () => [...collectionBooks].sort((a, b) => (b.addedAt ?? "").localeCompare(a.addedAt ?? "")).slice(0, 10),
    [collectionBooks],
  );
  const homeReading = useMemo(
    () =>
      collectionBooks
        .filter((item) => simplifyStatus(item.readingStatus, item.isRead) === "en_cours")
        .sort((a, b) => (b.updatedAt ?? b.addedAt ?? "").localeCompare(a.updatedAt ?? a.addedAt ?? "")),
    [collectionBooks],
  );
  // Série du livre ouvert (fiche du catalogue ou titre) : tomes voisins et manquants.
  const ownedSeries = useMemo(() => {
    if (!ownedBook) return undefined;
    const group = groupSeries(collectionBooks).find((item) => item.books.some((other) => other.isbn === ownedBook.isbn));
    if (!group) return undefined;
    const index = group.books.findIndex((other) => other.isbn === ownedBook.isbn);
    return {
      name: group.series,
      volume: seriesInfo(ownedBook).volume,
      count: group.books.length,
      missing: group.missing,
      previous: group.books[index - 1],
      next: group.books[index + 1],
    };
  }, [ownedBook, collectionBooks]);
  // Tome voisin : remplace la fiche, pour que Retour ramène toujours à la liste.
  const openOwnedBook = (isbn: string) =>
    navigate(`/collection/${encodeURIComponent(isbn)}`, { replace: true, state: location.state });
  // Complète la série et le tome des livres qui n'en ont pas (BnF puis
  // Wikidata, via le serveur), par lots, et enregistre ce qui est trouvé.
  const completeSeries = async () => {
    if (!user || seriesCheck.status === "running") return;
    // Copie de travail : la seconde étape regroupe les séries avec ce que la
    // première vient de trouver, sans attendre le rendu.
    let working = collectionBooks;
    const applyPatches = (patches: Map<string, Partial<CollectionBook>>) => {
      if (!patches.size) return;
      const merge = (books: CollectionBook[]) =>
        books.map((item) => (patches.has(item.isbn) ? { ...item, ...patches.get(item.isbn) } : item));
      working = merge(working);
      setCollectionBooks(merge);
    };
    const todo = booksNeedingSeries(working);
    const progress = { total: todo.length + seriesNeedingTotal(working).length, done: 0, found: 0, totals: 0 };
    if (!progress.total) {
      setSeriesCheck({ status: "done", ...progress });
      return;
    }
    setSeriesCheck({ status: "running", ...progress });
    try {
      // 1. Série et tome des livres qui n'en ont pas (BnF puis Wikidata).
      for (let start = 0; start < todo.length; start += SERIES_LOOKUP_BATCH) {
        const batch = todo.slice(start, start + SERIES_LOOKUP_BATCH);
        const { results } = await lookupSeries(
          batch.map((book) => ({ isbn: book.isbn, title: book.title, author: book.authors?.[0] ?? null })),
        );
        const patches = new Map<string, Partial<CollectionBook>>();
        for (const result of results) {
          const book = batch.find((item) => item.isbn === result.isbn);
          const patch = book && seriesPatch(book, result);
          if (!book || !patch) continue;
          await updateDoc(doc(db, `users/${user.uid}/collection`, book.isbn), patch);
          patches.set(book.isbn, patch);
          if (patch.series || patch.volume) progress.found += 1;
        }
        applyPatches(patches);
        progress.done += batch.length;
        setSeriesCheck({ status: "running", ...progress });
      }
      // 2. Nombre total de tomes de chaque série (Wikidata), pour montrer aussi
      //    les tomes manquants après le dernier possédé.
      const series = seriesNeedingTotal(working);
      progress.total = progress.done + series.length;
      for (let start = 0; start < series.length; start += SERIES_TOTAL_BATCH) {
        const batch = series.slice(start, start + SERIES_TOTAL_BATCH);
        const { results } = await lookupSeriesTotals(batch.map(({ series: name, author }) => ({ series: name, author })));
        const patches = new Map<string, Partial<CollectionBook>>();
        for (const [index, result] of results.entries()) {
          const patch = totalPatch(result);
          if (!patch) continue;
          for (const book of batch[index].books) {
            await updateDoc(doc(db, `users/${user.uid}/collection`, book.isbn), patch);
            patches.set(book.isbn, patch);
          }
          if (patch.seriesTotal) progress.totals += 1;
        }
        applyPatches(patches);
        progress.done += batch.length;
        setSeriesCheck({ status: "running", ...progress });
      }
      setSeriesCheck({ status: "done", ...progress });
    } catch (error) {
      setSeriesCheck({
        status: "error",
        ...progress,
        message: isCatalogRateLimited(error)
          ? error.message
          : "La recherche des séries s’est interrompue. Ce qui a été trouvé est enregistré ; relancez pour continuer.",
      });
    }
  };
  const openSeriesInCollection = (name: string) => {
    // « Voir toute la série » : sans filtre resté actif, qui cacherait des tomes.
    preferSeriesView();
    showWholeCollection();
    setCollectionSearchQuery(name);
    navigate("/collection");
  };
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

  const handleLend = async (isbn: string, to: string | null, remindDays: number | null = 30) => {
    const target = collectionBooks.find((item) => item.isbn === isbn);
    if (!target) return;
    const loan = to ? { to, since: new Date().toISOString(), remindDays } : undefined;
    // Affichage immédiat, avant même la réponse du serveur.
    setCollectionBooks((books) => books.map((item) => (item.isbn === isbn ? { ...item, loan } : item)));
    await updateBookInFirestore({ ...target, loan });
    const when = LOAN_REMINDER_CHOICES.find((choice) => choice.days === remindDays)?.label;
    setAddMessage({
      text: to
        ? `« ${target.title} » est noté comme prêté à ${to}.${remindDays === null ? "" : ` Rappel dans ${when ?? `${remindDays} jours`}.`}`
        : `« ${target.title} » est revenu : le prêt est clos.`,
      type: "success",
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
    <div className="k-paper relative isolate min-h-screen font-text text-ink">
      {/* Décor de fond de la page (src/illustrations, maquette phase9). */}
      {backdropPage && <PageBackdrop page={backdropPage} />}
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
        <div className="mx-auto max-w-4xl px-4 pt-4 lg:px-8" aria-live="polite" aria-atomic="true">
          <Notice>{authMessage.text}</Notice>
        </div>
      )}

      {/* Contenu principal : accueil, recherche, fiche */}
      <main id="contenu" className={`mx-auto max-w-6xl px-4 sm:px-6 ${user && !book ? "pb-28 md:pb-16" : "pb-16"}`}>
        {/* Le scanner passe devant tous les écrans (accueil, collection, fiche,
            envies) : avant, il ne s'affichait que depuis l'accueil. */}
        {scanning ? (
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
        ) : location.pathname === "/envies" ? (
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
                onLend={(to, remindDays) => void handleLend(ownedBook.isbn, to, remindDays)}
                series={ownedSeries}
                onOpenSeries={openSeriesInCollection}
                onOpenVolume={openOwnedBook}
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
              onlyLent={collectionOnlyLent}
              onOnlyLentChange={setCollectionOnlyLent}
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
              onExport={() => setShowExport(true)}
              onScan={() => setShowScanModeModal(true)}
              onSearchCatalog={(text) => {
                goHome();
                if (text) void handleTextSearch(text);
              }}
              onManageLibraries={() => setShowLibraryManager(true)}
              seriesCheck={seriesCheck}
              seriesToCheck={booksNeedingSeries(collectionBooks).length + seriesNeedingTotal(collectionBooks).length}
              onCompleteSeries={() => void completeSeries()}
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
            illustration={
              bookLookup === "error" && isOffline ? (
                <Illustration>
                  <SceneOffline />
                </Illustration>
              ) : undefined
            }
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
              wishIsbns={wishIsbns}
              onToggleWish={(target) => void toggleWish(target)}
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
            readingNow={homeReading}
            recentlyAdded={homeRecent}
            onOpenBook={(isbn) => navigate(`/collection/${encodeURIComponent(isbn)}`)}
            loans={homeLoans}
            onOpenLoans={openLoans}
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

      {/* Ajout à la main */}
      {showManualAdd && (
        <BookFormDialog
          open
          onClose={closeManualAdd}
          title="Ajouter un livre à la main"
          values={manualBook}
          onChange={setManualBook}
          onSubmit={submitManualBook}
          submitLabel={user ? "Ajouter à ma collection" : "Me connecter pour l'enregistrer"}
          busy={manualSaving}
          genres={availableGenres}
          libraries={userLibraries}
          notice={
            !user ? (
              <Notice>Vous pouvez remplir la fiche maintenant : elle est gardée pendant la connexion.</Notice>
            ) : undefined
          }
        />
      )}

      {/* Modification d'un livre */}
      {bookToEdit && showEditModal && (
        <BookFormDialog
          open
          onClose={() => {
            setShowEditModal(false);
            setBookToEdit(null);
          }}
          title="Modifier le livre"
          values={editValues}
          onChange={setEditValues}
          onSubmit={saveEditedBook}
          submitLabel="Enregistrer"
          genres={availableGenres}
          libraries={userLibraries}
          identifier={bookToEdit.isManualEntry ? undefined : bookToEdit.isbn}
        />
      )}

      {/* Library Manager Modal */}
      <LibrariesDialog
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
            onCreateLibrary={quickCreateLibrary}
            onClose={() => setShowShelfImport(false)}
            onConfirm={handleShelfImportConfirm}
          />
        </Suspense>
      )}

      {/* Gestion des utilisateurs (admin) */}
      {showUserManagement && (
        <Suspense fallback={null}>
          <UserManagement onClose={closeUserManagementModal} />
        </Suspense>
      )}

      {/* Post-Scan Confirmation Modal */}
      {showPostScanConfirm && scannedBookData && (
        <PostScanDialog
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
          adding={addingToCollection}
          libraries={userLibraries}
          selectedLibraries={selectedLibrariesForAdd}
          onLibrarySelectionChange={setSelectedLibrariesForAdd}
          onCreateLibrary={quickCreateLibrary}
        />
      )}

      {/* Bulk Add Confirmation Modal */}
      <BulkAddConfirmModal
        isbns={bulkScannedIsbns}
        isOpen={showBulkConfirmModal}
        onConfirm={handleBulkAddConfirm}
        onCancel={handleBulkAddCancel}
        userLibraries={userLibraries}
        onCreateLibrary={quickCreateLibrary}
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

      {/* Retrait groupé de livres */}
      <Dialog
        open={showBulkDeleteModal}
        onClose={closeBulkDeleteModal}
        title={`Retirer ${selectedBooks.length} livre${selectedBooks.length > 1 ? "s" : ""} ?`}
        description="Ils quitteront votre collection, avec leurs notes, statuts et prêts. Cette action est définitive."
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={closeBulkDeleteModal}>
              Annuler
            </Button>
            <Button
              variant="danger"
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
            >
              Retirer {selectedBooks.length} livre{selectedBooks.length > 1 ? "s" : ""}
            </Button>
          </>
        }
      />

      {/* Rangement groupé dans des bibliothèques */}
      <Dialog
        open={showBulkLibraryModal}
        onClose={() => {
          setShowBulkLibraryModal(false);
          setBulkLibrarySelection([]);
        }}
        title="Ranger dans des bibliothèques"
        description={`${selectedBooks.length} livre${selectedBooks.length > 1 ? "s" : ""} sélectionné${selectedBooks.length > 1 ? "s" : ""}.`}
        size="sm"
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => {
                setShowBulkLibraryModal(false);
                setBulkLibrarySelection([]);
              }}
            >
              Annuler
            </Button>
            <Button disabled={bulkLibrarySelection.length === 0} onClick={handleBulkAddToLibraries}>
              Ranger
            </Button>
          </>
        }
      >
        <div className="flex flex-wrap gap-2">
          {userLibraries.map((library) => {
            const selected = bulkLibrarySelection.includes(library.id);
            return (
              <button
                key={library.id}
                type="button"
                aria-pressed={selected}
                onClick={() =>
                  setBulkLibrarySelection((current) =>
                    selected ? current.filter((id) => id !== library.id) : [...current, library.id],
                  )
                }
                className={`k-ui inline-flex min-h-11 items-center gap-2 rounded-full border px-4 font-ui text-sm font-medium transition-colors ${
                  selected ? "border-ink bg-ink text-paper" : "border-rule text-ink-2 hover:border-ink hover:text-ink"
                }`}
              >
                <span aria-hidden="true" className="size-2.5 rounded-full" style={{ backgroundColor: library.color }} />
                {library.name}
              </button>
            );
          })}
        </div>
      </Dialog>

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
          onExport={() => {
            closeSettingsModal();
            window.setTimeout(() => setShowExport(true), 150);
          }}
        />
      )}

      {user && (
        <ExportDialog
          open={showExport}
          onClose={() => setShowExport(false)}
          books={collectionBooks}
          libraries={userLibraries}
          onExportCsv={(libraryId) => exportCollectionToCSV(libraryId)}
          onExportPdf={(libraryId) => void exportCollectionToPDF(libraryId)}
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
          onExport={() => setShowExport(true)}
          loanCount={homeLoans.total}
          onLoans={openLoans}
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
              openCollection();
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

      {/* Boutons flottants empilés au-dessus des onglets ; masqués quand une
          barre d'action (.k-action-bar) est à l'écran, voir index.css. */}
      <div className="k-float-dock pointer-events-none fixed bottom-[calc(80px+env(safe-area-inset-bottom))] right-4 z-30 flex flex-col items-end gap-2 md:bottom-5">
        <UpdateNotice />
        <ScrollToTop />
        <PWAInstallPrompt />
      </div>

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
