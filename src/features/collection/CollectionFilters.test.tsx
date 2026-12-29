import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_FILTERS, type FilterState } from "../../types/filters";
import type { UserLibrary } from "../../types/library";
import CollectionPage from "./CollectionPage";
import { PREFS_KEY } from "./collectionPrefs";
import type { OwnedBookData } from "./OwnedBook";

/** Filtres essayés comme à l'écran : on touche, puis on compte les livres affichés. */

const LIBRARIES = [
  { id: "sf", name: "SF", createdAt: "" },
  { id: "polars", name: "Polars", createdAt: "" },
  { id: "vide", name: "Manga", createdAt: "" },
  { id: "coeurs", name: "Coups de coeur", createdAt: "" },
] as UserLibrary[];

const loan = { to: "Léa", since: new Date().toISOString() };
const BOOKS = [
  { isbn: "1", title: "1Q84. Livre 2", authors: ["Haruki Murakami"], readingStatus: "a_lire", isFavorite: true, genre: "Roman" },
  { isbn: "2", title: "Dune", authors: ["Frank Herbert"], series: "Cycle de Dune", volume: "1", readingStatus: "lu", isRead: true, isFavorite: true, libraries: ["sf"], loan },
  { isbn: "3", title: "Le Messie de Dune", authors: ["Frank Herbert"], series: "Cycle de Dune", volume: "2", readingStatus: "non_lu", libraries: ["sf"] },
  { isbn: "4", title: "Les Enfants de Dune", authors: ["Frank Herbert"], series: "Cycle de Dune", volume: "4", readingStatus: "en_cours", libraries: ["sf"], bookType: "numerique" },
  { isbn: "5", title: "Sœurs de sang", authors: ["Val McDermid"], readingStatus: "abandonne", libraries: ["polars"], genre: "Policier" },
  { isbn: "6", title: "Le Poète", authors: ["Michael Connelly"], isRead: true, libraries: ["polars"], loan },
].map((item) => ({ addedAt: "2026-01-01", isRead: false, ...item })) as unknown as OwnedBookData[];

interface Start {
  filters?: Partial<FilterState>;
  library?: string | null;
  lent?: boolean;
  query?: string;
  selected?: string[];
}

function Harness({ start }: { start: Start }) {
  const [filters, setFilters] = useState<FilterState>({ ...EMPTY_FILTERS, ...start.filters });
  const [query, setQuery] = useState(start.query ?? "");
  const [library, setLibrary] = useState(start.library ?? null);
  const [lent, setLent] = useState(start.lent ?? false);
  const [selected, setSelected] = useState(start.selected ?? []);
  return (
    <CollectionPage
      books={BOOKS}
      libraries={LIBRARIES}
      filters={filters}
      onFiltersChange={setFilters}
      genres={["Policier", "Roman"]}
      query={query}
      onQueryChange={setQuery}
      libraryView={library}
      onLibraryViewChange={setLibrary}
      onlyLent={lent}
      onOnlyLentChange={setLent}
      selectionMode={Boolean(start.selected)}
      onSelectionModeChange={vi.fn()}
      selected={selected}
      onSelectedChange={setSelected}
      onOpenBook={vi.fn()}
      onBulkDelete={vi.fn()}
      onBulkLibraries={vi.fn()}
      onExport={vi.fn()}
      onScan={vi.fn()}
      onSearchCatalog={vi.fn()}
      onManageLibraries={vi.fn()}
    />
  );
}

const open = (start: Start = {}) => render(<Harness start={start} />);
const libraryRow = () => within(screen.getByRole("group", { name: "Bibliothèque affichée" }));
const statusRow = () => within(screen.getByRole("group", { name: "Statut de lecture" }));
const statusChip = (name: RegExp) => statusRow().getByRole("button", { name });
const announced = (chip: HTMLElement) => Number(chip.textContent?.match(/\d+/)?.[0]);
// Titre exact : « Dune » ne doit pas être confondu avec « Le Messie de Dune ».
const shownTitles = () => BOOKS.map((book) => book.title).filter((title) => screen.queryAllByText(title).length > 0);
const statusLine = () => screen.getAllByRole("status")[0].textContent;

beforeEach(() => localStorage.setItem(PREFS_KEY, JSON.stringify({ sort: "title", view: "list" })));
afterEach(cleanup);

describe("coups de cœur", () => {
  it("un livre marqué d'un cœur se retrouve d'un geste", () => {
    open();
    const chip = statusChip(/Coups de cœur/);
    expect(announced(chip)).toBe(2);
    fireEvent.click(chip);
    expect(shownTitles()).toEqual(["1Q84. Livre 2", "Dune"]);
    fireEvent.click(statusChip(/Coups de cœur/));
    expect(shownTitles()).toHaveLength(BOOKS.length);
  });

  it("une bibliothèque vide du même nom mène au bon filtre", () => {
    open();
    fireEvent.click(libraryRow().getByRole("button", { name: "Coups de coeur" }));
    expect(screen.getByRole("heading", { name: "Cette bibliothèque est vide" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Voir mes coups de cœur" }));
    expect(shownTitles()).toEqual(["1Q84. Livre 2", "Dune"]);
  });
});

describe("bibliothèques", () => {
  it.each([
    ["Toutes", 6],
    ["SF", 3],
    ["Polars", 2],
  ])("%s", (name, count) => {
    open({ library: "vide" });
    fireEvent.click(libraryRow().getByRole("button", { name }));
    expect(shownTitles()).toHaveLength(count);
  });

  it("une bibliothèque vide le dit et ramène à la collection", () => {
    open({ library: "vide" });
    expect(screen.getByRole("heading", { name: "Cette bibliothèque est vide" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Voir toute la collection" }));
    expect(shownTitles()).toHaveLength(BOOKS.length);
  });

  it("une bibliothèque supprimée ne vide pas la collection", () => {
    open({ library: "supprimee" });
    expect(shownTitles()).toHaveLength(BOOKS.length);
    expect(libraryRow().getByRole("button", { name: "Toutes" }).getAttribute("aria-pressed")).toBe("true");
  });
});

describe("le nombre annoncé est celui des livres affichés", () => {
  const starts: Array<[string, Start]> = [
    ["sans filtre", {}],
    ["dans SF", { library: "sf" }],
    ["dans Polars", { library: "polars" }],
    ["avec une recherche", { query: "dune" }],
    ["prêtés seulement", { lent: true }],
    ["coups de cœur seulement", { filters: { favorites: true } }],
    ["avec un genre", { filters: { genre: ["Policier"] } }],
    ["lus et coups de cœur", { filters: { readingStatus: ["lu"], favorites: true } }],
  ];
  const chips = [/^Tous/, /^À lire/, /^En cours/, /^Lus/, /^Abandonnés/, /^Coups de cœur/, /^Prêtés/];

  it.each(starts)("%s", (_, start) => {
    for (const name of chips) {
      open(start);
      const chip = statusChip(name);
      // « Coups de cœur » et « Prêtés » déjà actifs : les toucher les retire.
      const alreadyOn = !/Tous/.test(String(name)) && chip.getAttribute("aria-pressed") === "true";
      const expected = announced(chip);
      if (!alreadyOn) fireEvent.click(chip);
      expect(shownTitles()).toHaveLength(expected);
      cleanup();
    }
  });

  it("la fenêtre des filtres aussi, prêts compris", () => {
    open({ lent: true });
    fireEvent.click(screen.getByRole("button", { name: /^Filtres/ }));
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByRole("button", { name: "Voir 2 livres" })).toBeTruthy();
    fireEvent.click(dialog.getByRole("button", { name: "Coups de cœur" }));
    fireEvent.click(dialog.getByRole("button", { name: "Voir 1 livre" }));
    expect(shownTitles()).toEqual(["Dune"]);
  });
});

describe("pastilles et remise à zéro", () => {
  it("plusieurs statuts choisis restent tous visibles", () => {
    open({ filters: { readingStatus: ["lu", "en_cours"] } });
    const pressed = statusRow().getAllByRole("button").filter((chip) => chip.getAttribute("aria-pressed") === "true");
    expect(pressed.map((chip) => chip.textContent?.replace(/\d+/, ""))).toEqual(["En cours", "Lus"]);
  });

  it("« Tout réafficher » retire aussi le filtre des prêts", () => {
    open({ lent: true, query: "introuvable", library: "sf", filters: { genre: ["Roman"] } });
    fireEvent.click(screen.getByRole("button", { name: "Tout réafficher" }));
    expect(shownTitles()).toHaveLength(BOOKS.length);
  });

  it("la sélection signale les livres hors de la vue", () => {
    open({ library: "sf", selected: ["2", "5"] });
    expect(statusLine()).toBe("2 sélectionnés, dont 1 hors de cette vue");
    fireEvent.click(screen.getByRole("button", { name: "Tout sélectionner" }));
    expect(statusLine()).toBe("4 sélectionnés, dont 1 hors de cette vue");
    fireEvent.click(screen.getByRole("button", { name: "Tout désélectionner" }));
    expect(statusLine()).toBe("0 sélectionné");
  });
});

describe("séries avec un filtre actif", () => {
  it("un tome possédé mais filtré n'est pas annoncé manquant", () => {
    localStorage.setItem(PREFS_KEY, JSON.stringify({ sort: "series", view: "series" }));
    open({ filters: { readingStatus: ["lu"] } });
    expect(screen.getByText("Manque 3")).toBeTruthy();
  });

  it("série ouverte : seul le vrai manque a une case", () => {
    localStorage.setItem(PREFS_KEY, JSON.stringify({ sort: "series", view: "grid" }));
    open({ query: "Dune", filters: { favorites: true } });
    expect(screen.getByText("3 tomes · manque 3 · 2 masqués par les filtres")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /manquant/ })).toHaveLength(1);
  });
});
