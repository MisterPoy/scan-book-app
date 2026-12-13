import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_FILTERS } from "../../types/filters";
import CollectionPage from "./CollectionPage";
import { PREFS_KEY } from "./collectionPrefs";
import type { OwnedBookData } from "./OwnedBook";

const kay = ["Guy Gavriel Kay"];
const books = [
  { isbn: "9782290048603", title: "Le Feu vagabond", authors: kay, series: "La tapisserie de Fionavar", volume: "2", seriesTotal: 3 },
  { isbn: "9782290052679", title: "La Voie obscure", authors: kay, series: "La tapisserie de Fionavar", volume: "3" },
  { isbn: "9782070542703", title: "Le petit prince", authors: ["Antoine de Saint-Exupéry"] },
] as unknown as OwnedBookData[];

function renderPage(query: string, onQueryChange = vi.fn(), onSearchCatalog = vi.fn()) {
  render(
    <CollectionPage
      books={books}
      libraries={[]}
      filters={EMPTY_FILTERS}
      onFiltersChange={vi.fn()}
      genres={[]}
      query={query}
      onQueryChange={onQueryChange}
      libraryView={null}
      onLibraryViewChange={vi.fn()}
      selectionMode={false}
      onSelectionModeChange={vi.fn()}
      selected={[]}
      onSelectedChange={vi.fn()}
      onOpenBook={vi.fn()}
      onBulkDelete={vi.fn()}
      onBulkLibraries={vi.fn()}
      onExport={vi.fn()}
      onScan={vi.fn()}
      onSearchCatalog={onSearchCatalog}
      onManageLibraries={vi.fn()}
    />,
  );
  return { onQueryChange, onSearchCatalog };
}

describe("série ouverte", () => {
  beforeEach(() => localStorage.setItem(PREFS_KEY, JSON.stringify({ sort: "series", view: "grid" })));
  afterEach(cleanup);

  it("place le tome manquant à son rang et le rend cherchable", () => {
    const { onSearchCatalog } = renderPage("La tapisserie de Fionavar");
    expect(screen.getByRole("heading", { name: "La tapisserie de Fionavar" })).toBeTruthy();
    expect(screen.getByText("2 tomes sur 3 · manque 1")).toBeTruthy();
    const grid = screen.getAllByRole("list").at(-1) as HTMLElement;
    const order = within(grid)
      .getAllByRole("listitem")
      .map((item) => item.textContent ?? "");
    expect(order[0]).toContain("Manquant");
    expect(order[1]).toContain("Le Feu vagabond");
    expect(order[2]).toContain("La Voie obscure");
    fireEvent.click(screen.getByRole("button", { name: /Tome 1 manquant/ }));
    expect(onSearchCatalog).toHaveBeenCalledWith("La tapisserie de Fionavar 1");
  });

  it("revient à la liste des séries", () => {
    const { onQueryChange } = renderPage("La tapisserie de Fionavar");
    // Le bouton de retour de l'en-tête (la bascule de vue a aussi un bouton « Séries »).
    const header = screen.getByRole("heading", { name: "La tapisserie de Fionavar" }).parentElement as HTMLElement;
    fireEvent.click(within(header).getByRole("button", { name: "Séries" }));
    expect(onQueryChange).toHaveBeenCalledWith("");
  });

  it("n'ajoute rien hors d'une série ouverte", () => {
    renderPage("");
    expect(screen.queryByText("Manquant")).toBeNull();
    expect(screen.queryByRole("heading", { name: "La tapisserie de Fionavar" })).toBeNull();
  });
});
