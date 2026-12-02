import { describe, expect, it } from "vitest";
import { matchesCollectionQuery, readingStats, sortBooks, sortableTitle } from "./collectionView";

const books = [
  { isbn: "1", title: "Le Petit Prince", authors: ["Antoine de Saint-Exupéry"], addedAt: "2026-01-02", publishedDate: "1999", readingStatus: "lu" as const, readAt: "2026-03-01" },
  { isbn: "2", title: "One Piece", authors: ["Eiichirō Oda"], series: "One Piece", volume: "10", addedAt: "2026-05-01", readingStatus: "en_cours" as const },
  { isbn: "3", title: "One Piece", authors: ["Eiichirō Oda"], series: "One Piece", volume: "2", addedAt: "2025-12-01", readingStatus: "non_lu" as const },
  { isbn: "4", title: "L'Étranger", authors: ["Albert Camus"], addedAt: "2024-06-01", publishedDate: "1942", isRead: true },
  { isbn: "5", title: "Dune", authors: ["Frank Herbert"], addedAt: "2026-02-01", readingStatus: "abandonne" as const },
];

describe("tri de la collection", () => {
  it("range les titres sans tenir compte des articles", () => {
    expect(sortableTitle("Le Petit Prince")).toBe("Petit Prince");
    expect(sortBooks(books, "title").map((book) => book.isbn)).toEqual(["5", "4", "2", "3", "1"]);
  });

  it("range les séries par numéro de tome (2 avant 10)", () => {
    const order = sortBooks(books, "series").map((book) => book.isbn);
    expect(order.indexOf("3")).toBeLessThan(order.indexOf("2"));
  });

  it("met les ajouts récents en premier et trie les auteurs par nom", () => {
    expect(sortBooks(books, "recent")[0].isbn).toBe("2");
    expect(sortBooks(books, "author")[0].isbn).toBe("4");
  });
});

describe("bilan de lecture", () => {
  it("compte les statuts simplifiés et les livres lus cette année", () => {
    expect(readingStats(books, 2026)).toEqual({
      total: 5,
      toRead: 1,
      reading: 1,
      read: 2,
      abandoned: 1,
      readThisYear: 1,
      addedThisYear: 3,
    });
  });
});

describe("recherche dans la collection", () => {
  it("ignore les accents et la casse, cherche aussi la série", () => {
    expect(matchesCollectionQuery(books[3], "etranger camus")).toBe(true);
    expect(matchesCollectionQuery(books[1], "one piece")).toBe(true);
    expect(matchesCollectionQuery(books[0], "dune")).toBe(false);
  });
});

describe("séries et tomes manquants", () => {
  it("regroupe une série et trouve les trous", async () => {
    const { groupSeries } = await import("./collectionView");
    const shelf = [
      { isbn: "1", title: "OP", series: "One Piece", volume: "1" },
      { isbn: "2", title: "OP", series: "one piece", volume: "2" },
      { isbn: "4", title: "OP", series: "One Piece", volume: "4" },
      { isbn: "6", title: "OP", series: "One Piece", volume: "6" },
      { isbn: "d", title: "Dune", series: "Cycle de Dune", volume: "1" },
      { isbn: "x", title: "Sans série" },
    ];
    const groups = groupSeries(shelf);
    expect(groups).toHaveLength(2);
    expect(groups[0]).toMatchObject({ series: "One Piece", volumes: [1, 2, 4, 6], missing: [3, 5] });
    expect(groups[0].books.map((book) => book.isbn)).toEqual(["1", "2", "4", "6"]);
    expect(groups[1]).toMatchObject({ series: "Cycle de Dune", missing: [] });
  });

  it("lit la série et le tome dans le titre quand la fiche n'en donne pas", async () => {
    const { seriesFromTitle } = await import("./collectionView");
    expect(seriesFromTitle("True beauty. [Tome 15]")).toEqual({ series: "True beauty", volume: "15" });
    expect(seriesFromTitle("True Beauty. 16")).toEqual({ series: "True Beauty", volume: "16" });
    expect(seriesFromTitle("Dune, tome 2")).toEqual({ series: "Dune", volume: "2" });
    expect(seriesFromTitle("Naruto vol. 03")).toEqual({ series: "Naruto", volume: "3" });
    expect(seriesFromTitle("One Piece T.12")).toEqual({ series: "One Piece", volume: "12" });
    expect(seriesFromTitle("Le Chat. 3")).toEqual({ series: "Le Chat", volume: "3" });
    expect(seriesFromTitle("Fahrenheit 451")).toBeNull();
    expect(seriesFromTitle("1984")).toBeNull();
    expect(seriesFromTitle("Le Petit Prince")).toBeNull();
  });

  it("regroupe les tomes repérés par le titre, sans tenir compte de la casse", async () => {
    const { groupSeries } = await import("./collectionView");
    const shelf = [
      { isbn: "16", title: "True Beauty. 16" },
      { isbn: "15", title: "True beauty. [Tome 15]" },
      { isbn: "13", title: "True beauty. [Tome 13]" },
      { isbn: "s", title: "Seul. 2" },
      { isbn: "p", title: "Le Petit Prince" },
    ];
    const groups = groupSeries(shelf);
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ volumes: [13, 15, 16], missing: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14] });
    expect(groups[0].books.map((book) => book.isbn)).toEqual(["13", "15", "16"]);
  });
});
