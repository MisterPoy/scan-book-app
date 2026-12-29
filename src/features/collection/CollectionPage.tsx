import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import BookCover from "../../components/BookCover";
import BookShelf from "../../components/brand/BookShelf";
import PageBackdrop from "../../illustrations/PageBackdrop";
import { Illustration, SceneEmptyCollection, SceneNoSeries } from "../../illustrations/scenes";
import type { ReadingStatus } from "../../components/BookMetadata";
import Button from "../../components/ui/Button";
import { EmptyState, Kicker, SeriesLabel, StatusTag } from "../../components/ui/Display";
import { BackIcon, CheckIcon, ChevronRightIcon, CloseIcon, DownloadIcon, LibraryIcon, ScanIcon, SearchIcon } from "../../components/ui/icons";
import { filterBooks } from "../../hooks/useBookFilters";
import { activeFilterCount, EMPTY_FILTERS, type FilterState } from "../../types/filters";
import type { UserLibrary } from "../../types/library";
import {
  groupShownSeries,
  isFavoritesName,
  seriesInfo,
  matchesCollectionQuery,
  readingStats,
  SORT_LABELS,
  seriesKey,
  sortBooks,
  type CollectionSort,
  type ShownSeries,
} from "../../utils/collectionView";
import { simplifyStatus } from "../../utils/readingStatus";
import FiltersSheet from "./FiltersSheet";
import { readPrefs, savePrefs, type ViewMode } from "./collectionPrefs";
import { compactVolumes, isLoanOverdue } from "../../utils/shelfChecks";
import type { OwnedBookData } from "./OwnedBook";

const PAGE_SIZE = 40;
// Nombre de livres affichés, gardé quand on ouvre un livre puis revient :
// le Retour retombe ainsi à l'endroit quitté, même après « Voir plus ».
let rememberedVisible = PAGE_SIZE;

interface CollectionPageProps {
  books: OwnedBookData[];
  libraries: UserLibrary[];
  filters: FilterState;
  onFiltersChange: (filters: FilterState) => void;
  genres: string[];
  query: string;
  onQueryChange: (query: string) => void;
  libraryView: string | null;
  onLibraryViewChange: (libraryId: string | null) => void;
  selectionMode: boolean;
  onSelectionModeChange: (active: boolean) => void;
  selected: string[];
  onSelectedChange: (isbns: string[]) => void;
  onOpenBook: (book: OwnedBookData) => void;
  onBulkDelete: () => void;
  onBulkLibraries: () => void;
  /** Ouvre la fenêtre d'export (tableur ou PDF). */
  onExport: () => void;
  onScan: () => void;
  /** Chercher dans les catalogues (avec un texte : un tome manquant, par exemple). */
  onSearchCatalog: (query?: string) => void;
  onManageLibraries: () => void;
  /** Filtre « Prêtés » piloté de l'extérieur (lien « Mes prêts »). */
  onlyLent?: boolean;
  onOnlyLentChange?: (value: boolean) => void;
  /** Recherche des séries manquantes (BnF puis Wikidata). */
  seriesCheck?: SeriesCheckState;
  /** Livres dont la série ou le tome reste à chercher. */
  seriesToCheck?: number;
  onCompleteSeries?: () => void;
}

type SeriesCheckProgress = {
  /** Vérifications prévues : livres sans série, puis séries sans nombre de tomes. */
  total: number;
  done: number;
  /** Livres rattachés à une série ou dont le tome a été trouvé. */
  found: number;
  /** Séries dont le nombre total de tomes a été trouvé. */
  totals: number;
};

export type SeriesCheckState =
  | { status: "idle" }
  | ({ status: "running" | "done" } & SeriesCheckProgress)
  | ({ status: "error"; message: string } & SeriesCheckProgress);

function plural(count: number, word: string): string {
  return `${count} ${word}${count > 1 ? "s" : ""}`;
}

function checkSummary({ total, found, totals }: SeriesCheckProgress): string {
  if (total === 0) return "Tout est déjà vérifié.";
  const parts = [
    found ? `${plural(found, "livre")} rattaché${found > 1 ? "s" : ""} à sa série` : "",
    totals ? `nombre de tomes connu pour ${plural(totals, "série")}` : "",
  ].filter(Boolean);
  return parts.length
    ? `Terminé : ${parts.join(", ")}. Le reste se corrige à la main depuis la fiche d'un livre (Modifier).`
    : "Terminé : rien de nouveau dans les catalogues. Le reste se corrige à la main depuis la fiche d'un livre (Modifier).";
}

/** Bandeau discret en tête des séries : lancer la recherche, suivre, voir le résultat. */
function SeriesCheckPanel({
  state = { status: "idle" },
  toCheck = 0,
  onStart,
}: {
  state?: SeriesCheckState;
  toCheck?: number;
  onStart?: () => void;
}) {
  if (!onStart || (state.status === "idle" && toCheck === 0)) return null;
  const canStart = state.status === "idle" || state.status === "error" || (state.status === "done" && toCheck > 0);
  return (
    <div className="mb-3 rounded-[10px] border border-rule px-3.5 py-3" aria-live="polite">
      {state.status === "idle" && (
        <p className="font-ui text-[13.5px] text-ink-2">
          Kodeks peut compléter vos séries : rattacher les livres qui n'en ont pas et trouver le nombre de tomes de
          chaque série (BnF, Wikidata), sans toucher à ce que vous avez déjà indiqué.
        </p>
      )}
      {state.status === "running" && (
        <>
          <p className="font-ui text-[13.5px] text-ink-2">
            Recherche des séries… {state.done} / {state.total}
          </p>
          <div
            className="mt-2 h-1.5 overflow-hidden rounded-full bg-select"
            role="progressbar"
            aria-label="Recherche des séries"
            aria-valuemin={0}
            aria-valuemax={state.total}
            aria-valuenow={state.done}
          >
            <div
              className="h-full rounded-full bg-ink transition-[width] duration-300"
              style={{ width: `${state.total ? Math.max(4, Math.round((state.done / state.total) * 100)) : 0}%` }}
            />
          </div>
        </>
      )}
      {state.status === "done" && <p className="font-ui text-[13.5px] text-ink-2">{checkSummary(state)}</p>}
      {state.status === "error" && <p className="font-ui text-[13.5px] text-accent-ink">{state.message}</p>}
      {canStart && (
        <Button variant="secondary" size="sm" className="mt-2.5" onClick={onStart}>
          {state.status === "error" ? "Reprendre la recherche" : "Chercher les séries"}
        </Button>
      )}
    </div>
  );
}

/** Livre possédé ou case d'un tome manquant, dans la grille d'une série ouverte. */
type ShelfEntry = { kind: "book"; book: OwnedBookData } | { kind: "missing"; volume: number };

/** En-tête d'une série ouverte : retour aux séries, nom, tomes possédés et manquants. */
function OpenedSeriesHeader({ group, onBack }: { group: ShownSeries<OwnedBookData>; onBack: () => void }) {
  const owned = group.ownedVolumes.length;
  const summary = [
    owned ? `${plural(owned, "tome")}${group.total ? ` sur ${group.total}` : ""}` : plural(group.books.length + group.hidden, "livre"),
    group.missing.length
      ? `manque${group.missing.length > 1 ? "nt" : ""} ${compactVolumes(group.missing)}`
      : group.total
        ? "série complète"
        : "",
    group.hidden ? `${group.hidden} masqué${group.hidden > 1 ? "s" : ""} par les filtres` : "",
  ].filter(Boolean);
  return (
    <div className="mt-4">
      <button
        type="button"
        onClick={onBack}
        className="k-ui -ml-1.5 inline-flex min-h-10 items-center gap-1 rounded-[8px] px-1.5 font-ui text-[13.5px] font-semibold text-ink-2 transition-colors hover:bg-select hover:text-ink focus-visible:outline-2 focus-visible:outline-ink active:bg-select"
      >
        <BackIcon size={18} />
        Séries
      </button>
      <h2 className="mt-1 font-display text-[24px] leading-tight text-ink">{group.series}</h2>
      <p className="mt-0.5 font-ui text-[13px] text-ink-2">{summary.join(" · ")}</p>
      {!group.total && (
        <p className="mt-0.5 font-ui text-[12px] text-ink-3">
          Nombre total de tomes inconnu : seuls les manques avant votre dernier tome sont indiqués.
        </p>
      )}
    </div>
  );
}

/** Case d'un tome manquant dans la grille : même format qu'une couverture, en pointillés. */
function MissingVolumeCard({ volume, onSearch }: { volume: number; onSearch: (volume: number) => void }) {
  return (
    <li>
      <button
        type="button"
        onClick={() => onSearch(volume)}
        aria-label={`Tome ${volume} manquant : le chercher dans les catalogues`}
        className="k-ui group grid w-full gap-1.5 rounded-[6px] text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink"
      >
        <span className="grid aspect-[2/3] w-full place-content-center justify-items-center gap-1.5 rounded-[2px_5px_5px_2px] border-[1.5px] border-dashed border-ink-3 text-ink-3 transition-colors duration-200 group-hover:border-ink group-hover:bg-select group-hover:text-ink group-active:bg-select">
          <span className="font-display text-[26px] leading-none">T.{volume}</span>
          <span className="font-ui text-[10.5px] font-semibold uppercase tracking-[0.1em]">Manquant</span>
        </span>
        <span className="font-ui text-[12.5px] font-semibold leading-tight text-ink-2">Tome {volume}</span>
        <span className="-mt-1 inline-flex items-center gap-1 font-ui text-[11.5px] font-semibold text-accent-ink">
          <SearchIcon size={12} />
          Chercher
        </span>
      </button>
    </li>
  );
}

/** Ligne d'un tome manquant en vue Liste. */
function MissingVolumeRow({
  volume,
  series,
  onSearch,
}: {
  volume: number;
  series: string;
  onSearch: (volume: number) => void;
}) {
  return (
    <li className="border-b border-rule">
      <button
        type="button"
        onClick={() => onSearch(volume)}
        aria-label={`Tome ${volume} manquant : le chercher dans les catalogues`}
        className="k-ui grid w-full grid-cols-[48px_1fr_auto] items-center gap-3 px-1 py-2.5 text-left transition-colors hover:bg-select focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink active:bg-select"
      >
        <span className="grid aspect-[2/3] w-12 place-content-center rounded-[2px_4px_4px_2px] border-[1.5px] border-dashed border-ink-3 font-display text-[15px] text-ink-3">
          T.{volume}
        </span>
        <span className="min-w-0">
          <span className="block truncate font-display text-[16px] italic leading-tight text-ink-3">
            Tome {volume} — manquant
          </span>
          <span className="block truncate font-ui text-[12.5px] text-ink-3">{series}</span>
        </span>
        <span className="inline-flex items-center gap-1 font-ui text-[13px] font-semibold text-accent-ink">
          <SearchIcon size={14} />
          Chercher
        </span>
      </button>
    </li>
  );
}

const STATUS_CHIPS: Array<{ value: string | null; label: string }> = [
  { value: null, label: "Tous" },
  { value: "a_lire", label: "À lire" },
  { value: "en_cours", label: "En cours" },
  { value: "lu", label: "Lus" },
  { value: "abandonne", label: "Abandonnés" },
];

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div className="grid gap-0.5">
      <span className="font-text text-[26px] font-medium leading-none tabular-nums text-ink">{value}</span>
      <span className="font-ui text-xs text-ink-2">{label}</span>
    </div>
  );
}

function ChipButton({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`k-ui inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 font-ui text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
        selected ? "border-ink bg-ink text-paper" : "border-rule text-ink-2 hover:border-ink hover:text-ink"
      }`}
    >
      {children}
    </button>
  );
}

const VIEW_OPTIONS: Array<{ mode: ViewMode; label: string; icon: ReactNode }> = [
  {
    mode: "grid",
    label: "Grille",
    icon: <path d="M4 4h6.5v6.5H4zM13.5 4H20v6.5h-6.5zM4 13.5h6.5V20H4zM13.5 13.5H20V20h-6.5z" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" />,
  },
  { mode: "list", label: "Liste", icon: <path d="M4 6h16M4 12h16M4 18h16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" /> },
  { mode: "series", label: "Séries", icon: <path d="M5 4h3v16H5zM10 4h3v16h-3zM15 4h3v16h-3z" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" /> },
];

/** Séries de la collection : tomes possédés et tomes manquants. */
function SeriesView({
  groups,
  bookCount,
  onOpenSeries,
  onSearchVolume,
  checkPanel,
}: {
  groups: ShownSeries<OwnedBookData>[];
  /** Livres affichés, en série ou non. */
  bookCount: number;
  onOpenSeries: (series: string) => void;
  onSearchVolume: (series: string, volume: number) => void;
  /** Bandeau de recherche des séries manquantes. */
  checkPanel?: ReactNode;
}) {
  const loose = bookCount - groups.reduce((total, group) => total + group.books.length, 0);
  if (!groups.length) {
    return (
      <>
      {checkPanel}
      <EmptyState
        title="Aucune série repérée"
        illustration={
          <Illustration>
            <SceneNoSeries />
          </Illustration>
        }
      >
        Kodeks reconnaît une série grâce à la fiche du catalogue, ou à un titre numéroté comme « Naruto, tome 3 » ou «
        True Beauty. 16 » (au moins deux tomes). Vous pouvez aussi indiquer la série et le tome en modifiant la fiche
        d'un livre.
      </EmptyState>
      </>
    );
  }
  return (
    <div className="mt-1">
      {checkPanel}
      <p className="mb-2 font-ui text-[13px] text-ink-3">
        {groups.length} série{groups.length > 1 ? "s" : ""}, repérée{groups.length > 1 ? "s" : ""} par la fiche du
        catalogue ou par un titre numéroté. Touchez une série pour voir ses tomes.
      </p>
      <ul>
        {groups.map((group) => (
          <li key={group.series} className="border-b border-rule py-3">
            <button
              type="button"
              onClick={() => onOpenSeries(group.series)}
              className="k-ui grid w-full grid-cols-[76px_1fr_18px] items-center gap-3 rounded-[8px] text-left transition-colors hover:bg-select focus-visible:outline-2 focus-visible:outline-ink"
            >
              <span className="relative block h-[76px]">
                {group.books.slice(0, 3).map((book, index) => (
                  <span key={book.isbn} className="absolute top-0" style={{ left: index * 14, zIndex: 3 - index }}>
                    <BookCover
                      title={book.title}
                      authors={book.authors}
                      isbn={book.isbn}
                      customCoverUrl={book.customCoverUrl}
                      className="w-[48px] rounded-[2px_4px_4px_2px] shadow-cover"
                    />
                  </span>
                ))}
              </span>
              <span className="min-w-0">
                <span className="block font-display text-[19px] leading-tight text-ink">{group.series}</span>
                <span className="mt-0.5 block font-ui text-[13px] text-ink-2">
                  {group.books.length} tome{group.books.length > 1 ? "s" : ""}
                  {group.volumes.length ? ` · ${compactVolumes(group.volumes)}` : ""}
                  {group.total ? ` sur ${group.total}` : ""}
                </span>
                {group.missing.length > 0 && (
                  <span className="mt-1 block font-text text-[14px] italic text-accent-ink">
                    Manque{group.missing.length > 1 ? "nt" : ""} {compactVolumes(group.missing)}
                  </span>
                )}
              </span>
              <ChevronRightIcon size={18} className="text-ink-3" />
            </button>
            {group.missing.length > 0 && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5 pl-[88px]">
                <span className="mr-0.5 font-ui text-[12.5px] text-ink-3">Chercher</span>
                {group.missing.slice(0, 4).map((volume) => (
                  <button
                    key={volume}
                    type="button"
                    aria-label={`Chercher le tome ${volume} de ${group.series}`}
                    onClick={() => onSearchVolume(group.series, volume)}
                    className="k-ui inline-flex min-h-9 items-center rounded-full border border-rule px-3 font-ui text-[13px] font-semibold text-ink transition-colors hover:border-ink hover:bg-select focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                  >
                    Tome {volume}
                  </button>
                ))}
              </div>
            )}
          </li>
        ))}
      </ul>
      {loose > 0 && (
        <p className="mt-4 font-ui text-[13px] text-ink-3">
          {loose} livre{loose > 1 ? "s" : ""} hors série.
        </p>
      )}
    </div>
  );
}

export default function CollectionPage(props: CollectionPageProps) {
  const { books, libraries, filters, query, selectionMode, selected } = props;
  // Une bibliothèque supprimée pendant qu'on la regarde ne filtre plus rien.
  const activeLibrary = libraries.find((library) => library.id === props.libraryView);
  const libraryView = activeLibrary?.id ?? null;
  const [{ sort, view }, setPrefs] = useState(readPrefs);
  const [visible, setVisibleState] = useState(rememberedVisible);
  const setVisible = (next: number | ((count: number) => number)) =>
    setVisibleState((count) => {
      rememberedVisible = typeof next === "function" ? next(count) : next;
      return rememberedVisible;
    });
  const criteriaReady = useRef(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [onlyLentLocal, setOnlyLentLocal] = useState(false);
  const onlyLent = props.onlyLent ?? onlyLentLocal;
  const setOnlyLent = (next: boolean | ((value: boolean) => boolean)) => {
    const value = typeof next === "function" ? next(onlyLent) : next;
    if (props.onOnlyLentChange) props.onOnlyLentChange(value);
    else setOnlyLentLocal(value);
  };
  const longPress = useRef<{ timer: number | null; fired: boolean }>({ timer: null, fired: false });

  useEffect(() => {
    savePrefs({ sort, view });
  }, [sort, view]);

  // Revenir au début de la liste quand les critères changent (pas à l'ouverture).
  useEffect(() => {
    if (!criteriaReady.current) {
      criteriaReady.current = true;
      return;
    }
    rememberedVisible = PAGE_SIZE;
    setVisibleState(PAGE_SIZE);
  }, [filters, query, libraryView, sort, onlyLent]);

  const inLibrary = useMemo(
    () => (libraryView ? books.filter((book) => book.libraries?.includes(libraryView)) : books),
    [books, libraryView],
  );
  // Tous les critères à la fois : la liste, les compteurs des pastilles et le
  // bouton « Voir N livres » passent par ici, donc annoncent le même nombre.
  const booksMatching = useCallback(
    (wanted: FilterState, lentOnly: boolean) =>
      filterBooks(inLibrary, wanted).filter(
        (book) => matchesCollectionQuery(book, query) && (!lentOnly || Boolean(book.loan)),
      ),
    [inLibrary, query],
  );
  const shown = useMemo(() => sortBooks(booksMatching(filters, onlyLent), sort), [booksMatching, filters, onlyLent, sort]);
  const stats = useMemo(() => readingStats(books), [books]);
  // Chaque pastille annonce ce qu'on verra en la touchant, autres critères gardés.
  const chipCounts = useMemo(() => {
    const anyStatus = booksMatching({ ...filters, readingStatus: [] }, onlyLent);
    const byStatus: Record<string, number> = {};
    for (const book of anyStatus) {
      const status = simplifyStatus(book.readingStatus, book.isRead);
      byStatus[status] = (byStatus[status] ?? 0) + 1;
    }
    const lent = booksMatching(filters, true);
    return {
      all: anyStatus.length,
      byStatus,
      favorites: booksMatching({ ...filters, favorites: true }, onlyLent).length,
      lent: lent.length,
      overdue: lent.filter((book) => isLoanOverdue(book.loan)).length,
    };
  }, [booksMatching, filters, onlyLent]);
  const onlyFavorites = filters.favorites === true;
  const hasFavorites = useMemo(() => books.some((book) => book.isFavorite), [books]);
  const hasLoans = useMemo(() => books.some((book) => book.loan), [books]);
  // Filtres réglés dans la fenêtre et qu'aucune pastille ne montre.
  const extraFilters = activeFilterCount({ ...filters, readingStatus: [], favorites: onlyFavorites ? null : filters.favorites });
  const showAll = (next: FilterState = EMPTY_FILTERS) => {
    props.onFiltersChange(next);
    props.onQueryChange("");
    props.onLibraryViewChange(null);
    setOnlyLent(false);
  };
  const shownSeries = useMemo(() => groupShownSeries(books, shown), [books, shown]);
  // Série ouverte : la recherche porte sur le nom d'une série, triée par tome
  // (bouton d'une série dans la vue Séries, ou « Voir la série » d'une fiche).
  const openedSeries = useMemo<ShownSeries<OwnedBookData> | null>(() => {
    if (sort !== "series" || view === "series" || !query.trim()) return null;
    const wanted = seriesKey(query);
    return shownSeries.find((group) => seriesKey(group.series) === wanted) ?? null;
  }, [shownSeries, query, sort, view]);
  // Les tomes manquants prennent leur place entre les tomes possédés, et ceux
  // d'après le dernier possédé suivent celui-ci (pas en mode sélection).
  const entries = useMemo<ShelfEntry[]>(() => {
    const list = openedSeries ? shown : shown.slice(0, visible);
    const out: ShelfEntry[] = list.map((book) => ({ kind: "book", book }));
    if (!openedSeries || selectionMode || !openedSeries.missing.length) return out;
    const inSeries = new Set(openedSeries.books);
    const pending = [...openedSeries.missing];
    const result: ShelfEntry[] = [];
    let lastSeriesIndex = -1;
    for (const entry of out) {
      if (entry.kind === "book" && inSeries.has(entry.book)) {
        const volume = Number(seriesInfo(entry.book).volume?.match(/\d+/)?.[0]);
        while (Number.isFinite(volume) && pending.length && pending[0] < volume) {
          result.push({ kind: "missing", volume: pending.shift() as number });
        }
        result.push(entry);
        lastSeriesIndex = result.length - 1;
      } else {
        result.push(entry);
      }
    }
    result.splice(lastSeriesIndex + 1, 0, ...pending.map((volume): ShelfEntry => ({ kind: "missing", volume })));
    return result;
  }, [shown, visible, openedSeries, selectionMode]);
  const closeSeries = () => {
    props.onQueryChange("");
    setPrefs((prefs) => ({ ...prefs, view: "series" }));
  };
  const searchMissing = (volume: number) => {
    if (openedSeries) props.onSearchCatalog(`${openedSeries.series} ${volume}`);
  };
  // La sélection peut contenir des livres que les filtres cachent ensuite.
  const allShownSelected = shown.length > 0 && shown.every((book) => selected.includes(book.isbn));
  const hiddenSelected = selected.filter((isbn) => !shown.some((book) => book.isbn === isbn)).length;

  const toggleSelected = (isbn: string) =>
    props.onSelectedChange(selected.includes(isbn) ? selected.filter((id) => id !== isbn) : [...selected, isbn]);

  const pressStart = (book: OwnedBookData) => {
    longPress.current.fired = false;
    longPress.current.timer = window.setTimeout(() => {
      longPress.current.fired = true;
      if (!selectionMode) props.onSelectionModeChange(true);
      if (!selected.includes(book.isbn)) props.onSelectedChange([...selected, book.isbn]);
      navigator.vibrate?.(40);
    }, 500);
  };
  const pressEnd = () => {
    if (longPress.current.timer) window.clearTimeout(longPress.current.timer);
    longPress.current.timer = null;
  };
  const activate = (book: OwnedBookData) => {
    if (longPress.current.fired) {
      longPress.current.fired = false;
      return;
    }
    if (selectionMode) toggleSelected(book.isbn);
    else props.onOpenBook(book);
  };

  // Juste après « Tous » : en fin de ligne, elle serait hors de l'écran d'un téléphone.
  const favoritesChip = (hasFavorites || onlyFavorites) && (
    <ChipButton
      selected={onlyFavorites}
      onClick={() => props.onFiltersChange({ ...filters, favorites: onlyFavorites ? null : true })}
    >
      <svg viewBox="0 0 24 24" className="size-3.5 text-accent" aria-hidden="true">
        <path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z" fill="currentColor" />
      </svg>
      Coups de cœur
      <span className="tabular-nums opacity-60">{chipCounts.favorites}</span>
    </ChipButton>
  );

  if (books.length === 0) {
    return (
      <div className="mx-auto max-w-2xl pt-8">
        <EmptyState
          illustration={
            <Illustration>
              <SceneEmptyCollection />
            </Illustration>
          }
          title="Votre collection est vide"
          action={
            <div className="grid justify-items-center gap-1">
              <Button icon={<ScanIcon />} onClick={props.onScan}>
                Scanner mon premier livre
              </Button>
              <Button variant="link" onClick={() => props.onSearchCatalog()}>
                ou chercher un titre
              </Button>
            </div>
          }
        >
          Scannez le code-barres d'un livre ou cherchez-le par son titre : il rejoindra votre bibliothèque.
        </EmptyState>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl pt-5">
      <PageBackdrop page={view === "series" ? "series" : "collection"} />
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Kicker>
            {stats.total} livre{stats.total > 1 ? "s" : ""}
            {libraries.length ? ` · ${libraries.length} bibliothèque${libraries.length > 1 ? "s" : ""}` : ""}
          </Kicker>
          <h1 className="mt-2 font-display text-[2.6rem] leading-none tracking-[-0.02em] text-ink">Collection</h1>
        </div>
        <div className="flex gap-1">
          <Button variant="secondary" size="sm" icon={<DownloadIcon />} onClick={props.onExport}>
            Exporter
          </Button>
          <Button variant="ghost" size="sm" icon={<LibraryIcon />} onClick={props.onManageLibraries}>
            Bibliothèques
          </Button>
        </div>
      </header>

      <BookShelf className="mt-4" />
      {/* La planche de l'étagère tient lieu de filet du haut. */}
      <section aria-label="Bilan de lecture" className="mt-2 flex flex-wrap gap-x-6 gap-y-3 border-b border-rule py-3">
        <Stat value={stats.read} label="lus" />
        <Stat value={stats.reading} label="en cours" />
        <Stat value={stats.toRead} label="à lire" />
        <Stat value={stats.readThisYear} label={`lus en ${new Date().getFullYear()}`} />
        <Stat value={stats.addedThisYear} label={`ajoutés en ${new Date().getFullYear()}`} />
      </section>

      <div className="relative mt-4">
        <SearchIcon size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3" />
        <label htmlFor="recherche-collection" className="sr-only">
          Chercher dans ma collection
        </label>
        <input
          id="recherche-collection"
          type="search"
          value={query}
          onChange={(event) => props.onQueryChange(event.target.value)}
          placeholder="Titre, auteur, série ou ISBN"
          className="k-ui min-h-12 w-full rounded-[12px] border border-rule bg-raised pl-10 pr-11 font-text text-[16px] text-ink placeholder:text-ink-3 [&::-webkit-search-cancel-button]:hidden hover:border-ink-3 focus:border-ink focus:shadow-[0_0_0_3px_color-mix(in_srgb,var(--k-ink)_12%,transparent)] focus:outline-none"
        />
        {query && (
          <button
            type="button"
            onClick={() => props.onQueryChange("")}
            aria-label="Effacer la recherche"
            className="k-ui absolute right-1.5 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-[8px] text-ink-3 hover:bg-ink/[0.07] hover:text-ink"
          >
            <CloseIcon size={18} />
          </button>
        )}
      </div>

      {libraries.length > 0 && (
        <div className="-mx-4 mt-3 flex gap-1.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none]" role="group" aria-label="Bibliothèque affichée">
          <ChipButton selected={libraryView === null} onClick={() => props.onLibraryViewChange(null)}>
            Toutes
          </ChipButton>
          {libraries.map((library) => (
            <ChipButton
              key={library.id}
              selected={libraryView === library.id}
              onClick={() => props.onLibraryViewChange(library.id)}
            >
              <span aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: library.color }} />
              {library.name}
            </ChipButton>
          ))}
        </div>
      )}

      <div className="-mx-4 mt-2 flex gap-1.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none]" role="group" aria-label="Statut de lecture">
        {STATUS_CHIPS.map((chip) => (
          <Fragment key={String(chip.value)}>
            <ChipButton
              selected={chip.value === null ? filters.readingStatus.length === 0 : filters.readingStatus.includes(chip.value)}
              onClick={() => props.onFiltersChange({ ...filters, readingStatus: chip.value ? [chip.value] : [] })}
            >
              {chip.label}
              <span className="tabular-nums opacity-60">
                {chip.value ? chipCounts.byStatus[chip.value] ?? 0 : chipCounts.all}
              </span>
            </ChipButton>
            {chip.value === null && favoritesChip}
          </Fragment>
        ))}
        {(hasLoans || onlyLent) && (
          <ChipButton selected={onlyLent} onClick={() => setOnlyLent((value) => !value)}>
            Prêtés
            <span className="tabular-nums opacity-60">{chipCounts.lent}</span>
            {chipCounts.overdue > 0 && <span aria-label={`${chipCounts.overdue} prêt${chipCounts.overdue > 1 ? "s" : ""} de plus de 30 jours`} className="size-2 rounded-full bg-accent" />}
          </ChipButton>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-b border-rule pb-3">
        <p className="font-ui text-[13px] text-ink-2" role="status">
          {selectionMode
            ? `${selected.length} sélectionné${selected.length > 1 ? "s" : ""}${hiddenSelected ? `, dont ${hiddenSelected} hors de cette vue` : ""}`
            : `${shown.length} livre${shown.length > 1 ? "s" : ""}${activeLibrary ? ` dans « ${activeLibrary.name} »` : ""}`}
        </p>
        <div className="flex flex-wrap items-center gap-1">
          {selectionMode ? (
            <>
              <Button
                variant="ghost"
                size="sm"
                onClick={() =>
                  props.onSelectedChange(
                    allShownSelected ? [] : [...new Set([...selected, ...shown.map((book) => book.isbn)])],
                  )
                }
              >
                {allShownSelected ? "Tout désélectionner" : "Tout sélectionner"}
              </Button>
              <Button variant="ghost" size="sm" onClick={() => props.onSelectionModeChange(false)}>
                Terminer
              </Button>
            </>
          ) : (
            <>
              <Button variant="ghost" size="sm" onClick={() => setFiltersOpen(true)}>
                Filtres{extraFilters ? ` · ${extraFilters}` : ""}
              </Button>
              <label className="relative">
                <span className="sr-only">Trier par</span>
                <select
                  value={sort}
                  onChange={(event) => setPrefs((prefs) => ({ ...prefs, sort: event.target.value as CollectionSort }))}
                  className="k-ui min-h-11 cursor-pointer appearance-none rounded-[10px] bg-transparent pl-3 pr-8 font-ui text-sm font-semibold text-ink hover:bg-ink/[0.07] focus-visible:outline-2 focus-visible:outline-ink"
                >
                  {(Object.keys(SORT_LABELS) as CollectionSort[]).map((key) => (
                    <option key={key} value={key}>
                      {SORT_LABELS[key]}
                    </option>
                  ))}
                </select>
                <svg viewBox="0 0 24 24" className="pointer-events-none absolute right-2 top-1/2 size-4 -translate-y-1/2" aria-hidden="true">
                  <path d="m7 10 5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </label>
              <div role="group" aria-label="Affichage" className="flex rounded-[10px] border border-rule p-0.5">
                {VIEW_OPTIONS.map((option) => (
                  <button
                    key={option.mode}
                    type="button"
                    aria-pressed={view === option.mode}
                    onClick={() => setPrefs((prefs) => ({ ...prefs, view: option.mode }))}
                    className={`k-ui inline-flex h-10 items-center gap-1.5 rounded-[8px] px-2.5 font-ui text-[13.5px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-ink ${
                      view === option.mode ? "bg-ink text-paper" : "text-ink-2 hover:bg-ink/[0.07] hover:text-ink"
                    }`}
                  >
                    <svg viewBox="0 0 24 24" className="size-4" aria-hidden="true">
                      {option.icon}
                    </svg>
                    {option.label}
                  </button>
                ))}
              </div>
              <Button variant="ghost" size="sm" onClick={() => props.onSelectionModeChange(true)}>
                Sélectionner
              </Button>
            </>
          )}
        </div>
      </div>

      {openedSeries && <OpenedSeriesHeader group={openedSeries} onBack={closeSeries} />}

      {view === "series" && shown.length > 0 ? (
        <SeriesView
          groups={shownSeries}
          bookCount={shown.length}
          onOpenSeries={(series) => {
            props.onQueryChange(series);
            // Les tomes de la série, dans l'ordre.
            setPrefs((prefs) => ({ ...prefs, view: "grid", sort: "series" }));
          }}
          onSearchVolume={(series, volume) => props.onSearchCatalog(`${series} ${volume}`)}
          checkPanel={
            <SeriesCheckPanel state={props.seriesCheck} toCheck={props.seriesToCheck} onStart={props.onCompleteSeries} />
          }
        />
      ) : activeLibrary && inLibrary.length === 0 ? (
        hasFavorites && isFavoritesName(activeLibrary.name) ? (
          <EmptyState
            title="Cette bibliothèque est vide"
            action={
              <Button variant="secondary" onClick={() => showAll({ ...EMPTY_FILTERS, favorites: true })}>
                Voir mes coups de cœur
              </Button>
            }
          >
            Les livres marqués d'un cœur ne se rangent pas ici : ils sont dans le filtre « Coups de cœur », à côté des
            statuts de lecture.
          </EmptyState>
        ) : (
          <EmptyState
            title="Cette bibliothèque est vide"
            action={
              <Button variant="secondary" onClick={() => showAll()}>
                Voir toute la collection
              </Button>
            }
          >
            Pour y ranger des livres : « Sélectionner » dans la collection puis « Ranger… », ou « Ajouter à une
            bibliothèque » depuis la fiche d'un livre.
          </EmptyState>
        )
      ) : shown.length === 0 ? (
        <EmptyState
          title="Aucun livre ne correspond"
          action={
            <Button variant="secondary" onClick={() => showAll()}>
              Tout réafficher
            </Button>
          }
        >
          Modifiez la recherche ou les filtres pour retrouver vos livres.
        </EmptyState>
      ) : (
        <ul
          className={
            view === "grid"
              ? "mt-5 grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6"
              : "mt-1"
          }
        >
          {entries.map((entry) => {
            if (entry.kind === "missing") {
              return view === "grid" ? (
                <MissingVolumeCard key={`manquant-${entry.volume}`} volume={entry.volume} onSearch={searchMissing} />
              ) : (
                <MissingVolumeRow
                  key={`manquant-${entry.volume}`}
                  volume={entry.volume}
                  series={openedSeries?.series ?? ""}
                  onSearch={searchMissing}
                />
              );
            }
            const { book } = entry;
            const isSelected = selectionMode && selected.includes(book.isbn);
            const commonProps = {
              onClick: () => activate(book),
              onPointerDown: () => pressStart(book),
              onPointerUp: pressEnd,
              onPointerLeave: pressEnd,
              onContextMenu: (event: React.MouseEvent) => {
                event.preventDefault();
                if (!selectionMode) props.onSelectionModeChange(true);
                if (!selected.includes(book.isbn)) props.onSelectedChange([...selected, book.isbn]);
              },
              "aria-pressed": selectionMode ? isSelected : undefined,
              "aria-label": selectionMode ? `Sélectionner ${book.title}` : undefined,
            };
            const checkMark = selectionMode && (
              <span
                aria-hidden="true"
                className={`grid size-[22px] place-items-center rounded-[6px] border-[1.5px] ${
                  isSelected ? "border-ink bg-ink text-paper" : "border-ink-3 bg-surface/80"
                }`}
              >
                {isSelected && <CheckIcon size={14} />}
              </span>
            );
            return view === "grid" ? (
              <li key={book.isbn}>
                <button
                  type="button"
                  {...commonProps}
                  className={`k-ui group grid w-full select-none gap-1.5 rounded-[6px] text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink ${
                    isSelected ? "opacity-100" : ""
                  }`}
                >
                  <span className="relative block">
                    <BookCover
                      title={book.title}
                      authors={book.authors}
                      isbn={book.isbn}
                      customCoverUrl={book.customCoverUrl}
                      hoverZoom
                      className={`w-full rounded-[2px_5px_5px_2px] shadow-cover transition-transform duration-300 group-hover:-translate-y-0.5 ${
                        isSelected ? "ring-2 ring-ink ring-offset-2 ring-offset-paper" : ""
                      }`}
                    />
                    {checkMark && <span className="absolute left-1.5 top-1.5">{checkMark}</span>}
                    {book.loan && (
                      <span className={`absolute bottom-1.5 left-1.5 rounded-full px-1.5 font-ui text-[10.5px] font-semibold leading-5 shadow-sm ${isLoanOverdue(book.loan) ? "bg-accent text-white" : "bg-paper text-ink"}`}>
                        Prêté
                      </span>
                    )}
                    {seriesInfo(book).volume && (
                      <span
                        className="absolute bottom-1.5 right-1.5 min-w-5 rounded-full bg-paper px-1.5 text-center font-ui text-[11.5px] font-semibold leading-5 text-ink shadow-sm"
                        aria-label={`Tome ${seriesInfo(book).volume}`}
                      >
                        T.{seriesInfo(book).volume}
                      </span>
                    )}
                    {book.isFavorite && (
                      <span className="absolute right-1.5 top-1.5 text-accent" aria-label="Coup de cœur">
                        <svg viewBox="0 0 24 24" className="size-[18px] drop-shadow" aria-hidden="true">
                          <path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z" fill="currentColor" stroke="#fff" strokeWidth="1.2" />
                        </svg>
                      </span>
                    )}
                  </span>
                  <span className="line-clamp-2 font-ui text-[12.5px] font-semibold leading-tight text-ink">{book.title}</span>
                  <span className="-mt-1 truncate font-ui text-[11.5px] text-ink-3">{book.authors?.[0] ?? ""}</span>
                </button>
              </li>
            ) : (
              <li key={book.isbn} className="border-b border-rule">
                <button
                  type="button"
                  {...commonProps}
                  className={`k-ui grid w-full select-none grid-cols-[48px_1fr_auto] items-center gap-3 px-1 py-2.5 text-left transition-colors hover:bg-select focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink ${
                    isSelected ? "bg-select" : ""
                  }`}
                >
                  <BookCover
                    title={book.title}
                    authors={book.authors}
                    isbn={book.isbn}
                    customCoverUrl={book.customCoverUrl}
                    className="w-12 rounded-[2px_4px_4px_2px] shadow-cover"
                  />
                  <span className="min-w-0">
                    <span className="block truncate font-display text-[16px] leading-tight text-ink">{book.title}</span>
                    <span className="block truncate font-text text-[13px] text-ink-2">{book.authors?.join(", ")}</span>
                    {(seriesInfo(book).series || seriesInfo(book).volume) && (
                      <SeriesLabel series={seriesInfo(book).series} volume={seriesInfo(book).volume} />
                    )}
                  </span>
                  {checkMark || <StatusTag status={book.readingStatus as ReadingStatus | undefined} isRead={book.isRead} />}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {!openedSeries && visible < shown.length && (
        <div className="mt-6 grid justify-items-center gap-2">
          <Button variant="secondary" onClick={() => setVisible((count) => count + PAGE_SIZE)}>
            Voir {Math.min(PAGE_SIZE, shown.length - visible)} livres de plus
          </Button>
          <span className="font-ui text-xs text-ink-3">
            {visible} sur {shown.length}
          </span>
        </div>
      )}

      {selectionMode && selected.length > 0 && (
        <div className="k-action-bar sticky bottom-[calc(72px+env(safe-area-inset-bottom))] z-20 mt-5 flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-rule bg-surface px-4 py-3 shadow-raised md:bottom-4">
          <span className="font-ui text-[13.5px] text-ink-2">
            {selected.length} livre{selected.length > 1 ? "s" : ""}
          </span>
          <div className="flex gap-2">
            {libraries.length > 0 && (
              <Button variant="secondary" size="sm" onClick={props.onBulkLibraries}>
                Ranger…
              </Button>
            )}
            <Button variant="danger" size="sm" onClick={props.onBulkDelete}>
              Retirer
            </Button>
          </div>
        </div>
      )}

      <FiltersSheet
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        filters={filters}
        onApply={props.onFiltersChange}
        genres={props.genres}
        libraries={libraries}
        countFor={(draft) => booksMatching(draft, onlyLent).length}
      />

    </div>
  );
}
