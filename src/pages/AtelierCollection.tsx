import { useState } from "react";
import CollectionPage from "../features/collection/CollectionPage";
import OwnedBook, { type OwnedBookData } from "../features/collection/OwnedBook";
import HomeIntro from "../features/home/HomeIntro";
import ExportDialog from "../features/collection/ExportDialog";
import { EMPTY_FILTERS, type FilterState } from "../types/filters";
import { groupSeries, seriesInfo } from "../utils/collectionView";
import type { UserLibrary } from "../types/library";

/** Collection d'exemple (développement seulement, /atelier/collection). */
const LIBRARIES = [
  { id: "salon", name: "Salon", color: "#1f3a33", icon: "BK" },
  { id: "mangas", name: "Mangas", color: "#c2331a", icon: "BK" },
  // Vides : l'une se confond avec le filtre des cœurs, l'autre non.
  { id: "coeurs", name: "Coups de coeur", color: "#b8862d", icon: "HT" },
  { id: "polars", name: "Polars", color: "#1e2b45", icon: "BK" },
] as unknown as UserLibrary[];

const SAMPLE: OwnedBookData[] = [
  { isbn: "9782070612758", title: "Le Petit Prince", authors: ["Antoine de Saint-Exupéry"], addedAt: "2026-11-02T10:00:00Z", isRead: true, readingStatus: "lu", readAt: "2026-11-20T10:00:00Z", libraries: ["salon"], isFavorite: true, publisher: "Gallimard", publishedDate: "1999", pageCount: 96 } as OwnedBookData,
  { isbn: "9782723488525", title: "One Piece", authors: ["Eiichirō Oda"], series: "One Piece", volume: "1", addedAt: "2026-10-01T10:00:00Z", isRead: false, readingStatus: "en_cours", libraries: ["mangas"] },
  { isbn: "9782723488526", title: "One Piece", authors: ["Eiichirō Oda"], series: "One Piece", volume: "2", addedAt: "2026-10-02T10:00:00Z", isRead: false, readingStatus: "non_lu", libraries: ["mangas"] },
  { isbn: "9782266320481", title: "Dune", authors: ["Frank Herbert"], series: "Cycle de Dune", volume: "1", addedAt: "2026-09-01T10:00:00Z", isRead: false, readingStatus: "a_lire", description: "Sur Arrakis, planète des sables, la famille Atréides reçoit la charge de l'épice, la substance la plus précieuse de l'univers, et le piège qui l'accompagne." },
  { isbn: "9782070360024", title: "L'Étranger", authors: ["Albert Camus"], addedAt: "2025-05-01T10:00:00Z", isRead: true, readingStatus: "lu", libraries: ["salon"] },
  { isbn: "manual_1", title: "Carnet de lectures", authors: ["Moi"], addedAt: "2026-01-05T10:00:00Z", isRead: false, readingStatus: "abandonne", isManualEntry: true },
  { isbn: "9782723488527", title: "One Piece", authors: ["Eiichirō Oda"], series: "One Piece", volume: "5", addedAt: "2026-10-03T10:00:00Z", isRead: false, readingStatus: "a_lire", libraries: ["mangas"] },
  { isbn: "9782253004226", title: "Germinal", authors: ["Émile Zola"], addedAt: "2024-03-01T10:00:00Z", isRead: false, readingStatus: "a_lire", bookType: "numerique" },
  // Série sans fiche « série » : repérée par le titre.
  { isbn: "tb-16", title: "True Beauty. 16", authors: ["Yaongyi"], addedAt: "2026-11-20T10:00:00Z", isRead: false, readingStatus: "a_lire" },
  { isbn: "tb-15", title: "True beauty. [Tome 15]", authors: ["Yaongyi"], addedAt: "2026-11-19T10:00:00Z", isRead: false, readingStatus: "a_lire" },
  { isbn: "tb-14", title: "True beauty. [Tome 14]", authors: ["Yaongyi"], addedAt: "2026-11-18T10:00:00Z", isRead: false, readingStatus: "a_lire" },
];

export default function AtelierCollection() {
  const [exportOpen, setExportOpen] = useState(false);
  const [books, setBooks] = useState(SAMPLE);
  const [filters, setFilters] = useState<FilterState>(EMPTY_FILTERS);
  const [query, setQuery] = useState("");
  const [libraryView, setLibraryView] = useState<string | null>(null);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const update = (isbn: string, change: Partial<OwnedBookData>) =>
    setBooks((list) => list.map((book) => (book.isbn === isbn ? { ...book, ...change } : book)));
  const current = books.find((book) => book.isbn === open);
  const group = current ? groupSeries(books).find((item) => item.books.some((book) => book.isbn === current.isbn)) : undefined;
  const index = group && current ? group.books.findIndex((book) => book.isbn === current.isbn) : -1;
  const series =
    group && current
      ? { name: group.series, volume: seriesInfo(current).volume, count: group.books.length, missing: group.missing, previous: group.books[index - 1], next: group.books[index + 1] }
      : undefined;

  // ?accueil : aperçu de l'accueil d'un lecteur connecté, avec ces livres.
  if (typeof window !== "undefined" && window.location.search.includes("accueil")) {
    const recent = [...books].sort((a, b) => (b.addedAt ?? "").localeCompare(a.addedAt ?? ""));
    return (
      <div className="k-paper relative isolate min-h-dvh px-4 pb-28 font-text text-ink">
        <HomeIntro
          signedIn
          displayName="Greg"
          disabled={false}
          onScan={() => {}}
          onManualAdd={() => {}}
          onExample={() => {}}
          search={<div className="min-h-12 rounded-[10px] border border-rule bg-raised px-4 py-3 font-text text-ink-3">Titre, auteur ou ISBN</div>}
          collectionCount={books.length}
          onOpenCollection={() => {}}
          readingNow={books.filter((book) => book.readingStatus === "en_cours")}
          recentlyAdded={recent}
          onOpenBook={() => {}}
        />
      </div>
    );
  }

  return (
    <div className="k-paper relative isolate min-h-dvh px-4 pb-28 font-text text-ink">
      {current ? (
        <OwnedBook
          book={current}
          libraries={LIBRARIES}
          onBack={() => setOpen(null)}
          series={series}
          onOpenSeries={(name) => { setQuery(name); setOpen(null); }}
          onOpenVolume={setOpen}
          onStatusChange={(readingStatus) => update(current.isbn, { readingStatus, isRead: readingStatus === "lu" })}
          onTypeChange={(bookType) => update(current.isbn, { bookType })}
          onToggleFavorite={() => update(current.isbn, { isFavorite: !current.isFavorite })}
          onLibraryToggle={(id) =>
            update(current.isbn, {
              libraries: current.libraries?.includes(id)
                ? current.libraries.filter((item) => item !== id)
                : [...(current.libraries ?? []), id],
            })
          }
          onEdit={() => {}}
          onRemove={() => {}}
          onUpdateCover={() => {}}
          onLend={(to, remindDays) => update(current.isbn, { loan: to ? { to, since: new Date().toISOString(), remindDays } : undefined })}
        />
      ) : (
        <CollectionPage
          books={books}
          libraries={LIBRARIES}
          filters={filters}
          onFiltersChange={setFilters}
          genres={["Roman", "Manga"]}
          query={query}
          onQueryChange={setQuery}
          libraryView={libraryView}
          onLibraryViewChange={setLibraryView}
          selectionMode={selectionMode}
          onSelectionModeChange={(active) => {
            setSelectionMode(active);
            if (!active) setSelected([]);
          }}
          selected={selected}
          onSelectedChange={setSelected}
          onOpenBook={(book) => setOpen(book.isbn)}
          onBulkDelete={() => {}}
          onBulkLibraries={() => {}}
          onExport={() => setExportOpen(true)}
          onScan={() => {}}
          onSearchCatalog={() => {}}
          onManageLibraries={() => {}}
        />
      )}
      <ExportDialog open={exportOpen} onClose={() => setExportOpen(false)} books={books} libraries={LIBRARIES} onExportCsv={() => {}} onExportPdf={() => {}} />
    </div>
  );
}
