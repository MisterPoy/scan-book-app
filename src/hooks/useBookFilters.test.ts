import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { activeFilterCount, EMPTY_FILTERS, type FilterState } from "../types/filters";
import { filterBooks, useBookFilters, type CollectionBook } from "./useBookFilters";

const book = (isbn: string, fields: Partial<CollectionBook> = {}): CollectionBook => ({
  isbn,
  title: isbn,
  authors: [],
  addedAt: "2026-01-01",
  isRead: false,
  ...fields,
});

const shelf = [
  book("a-lire", { readingStatus: "a_lire", bookType: "physique", genre: "Fantasy", publishedDate: "1998", pageCount: 300, libraries: ["sf"] }),
  book("non-lu", { readingStatus: "non_lu", bookType: "numerique", genre: "fantasy", publishedDate: "March 3, 2005", pageCount: 120 }),
  book("en-cours", { readingStatus: "en_cours", bookType: "audio", genre: "Policier", publishedDate: "2012-05", libraries: ["sf", "polars"] }),
  book("lu", { readingStatus: "lu", isRead: true, isFavorite: true, publishedDate: "DL 2020", pageCount: 800, libraries: ["polars"] }),
  book("lu-ancien", { isRead: true, isFavorite: false }),
  book("abandonne", { readingStatus: "abandonne", isFavorite: true, authors: ["Haruki Murakami"] }),
];

const found = (filters: Partial<FilterState>) =>
  filterBooks(shelf, { ...EMPTY_FILTERS, ...filters }).map((item) => item.isbn);

describe("filtres de la collection, un par un", () => {
  it("sans filtre, montre tout", () => {
    expect(found({})).toHaveLength(shelf.length);
  });

  it.each([
    ["a_lire", ["a-lire", "non-lu"]],
    ["en_cours", ["en-cours"]],
    ["lu", ["lu", "lu-ancien"]],
    ["abandonne", ["abandonne"]],
  ])("statut %s", (status, expected) => {
    expect(found({ readingStatus: [status] })).toEqual(expected);
  });

  it("plusieurs statuts s'additionnent", () => {
    expect(found({ readingStatus: ["en_cours", "abandonne"] })).toEqual(["en-cours", "abandonne"]);
  });

  it.each([
    ["physique", ["a-lire", "lu", "lu-ancien", "abandonne"]], // format absent = papier
    ["numerique", ["non-lu"]],
    ["audio", ["en-cours"]],
  ])("format %s", (type, expected) => {
    expect(found({ bookType: [type] })).toEqual(expected);
  });

  it("genre, sans tenir compte de la casse", () => {
    expect(found({ genre: ["Fantasy"] })).toEqual(["a-lire", "non-lu"]);
    expect(found({ genre: ["Policier"] })).toEqual(["en-cours"]);
  });

  it("coups de cœur, les autres, tous", () => {
    expect(found({ favorites: true })).toEqual(["lu", "abandonne"]);
    expect(found({ favorites: false })).toEqual(["a-lire", "non-lu", "en-cours", "lu-ancien"]);
    expect(found({ favorites: null })).toHaveLength(shelf.length);
  });

  it("bibliothèques : une, plusieurs, inconnue", () => {
    expect(found({ libraries: ["sf"] })).toEqual(["a-lire", "en-cours"]);
    expect(found({ libraries: ["sf", "polars"] })).toEqual(["a-lire", "en-cours", "lu"]);
    expect(found({ libraries: ["inconnue"] })).toEqual([]);
  });

  it("année, quelle que soit l'écriture de la date", () => {
    expect(found({ yearRange: [2000, null] })).toEqual(["non-lu", "en-cours", "lu"]);
    expect(found({ yearRange: [null, 2005] })).toEqual(["a-lire", "non-lu"]);
    expect(found({ yearRange: [2005, 2012] })).toEqual(["non-lu", "en-cours"]);
  });

  it("pages, bornes comprises", () => {
    expect(found({ pageRange: [120, 300] })).toEqual(["a-lire", "non-lu"]);
    expect(found({ pageRange: [301, null] })).toEqual(["lu"]);
  });

  it("des bornes inversées sont remises dans l'ordre", () => {
    expect(found({ yearRange: [2012, 2005] })).toEqual(found({ yearRange: [2005, 2012] }));
    expect(found({ pageRange: [300, 120] })).toEqual(found({ pageRange: [120, 300] }));
  });

  it("auteur", () => {
    expect(found({ authors: ["murakami"] })).toEqual(["abandonne"]);
  });
});

describe("filtres combinés", () => {
  it("toute paire de filtres donne exactement les livres communs aux deux", () => {
    const singles: Array<Partial<FilterState>> = [
      ...["a_lire", "en_cours", "lu", "abandonne"].map((status) => ({ readingStatus: [status] })),
      ...["physique", "numerique", "audio"].map((type) => ({ bookType: [type] })),
      ...["Fantasy", "Policier"].map((genre) => ({ genre: [genre] })),
      ...["sf", "polars"].map((library) => ({ libraries: [library] })),
      { favorites: true },
      { favorites: false },
      { yearRange: [2000, 2015] },
      { pageRange: [100, 400] },
      { authors: ["murakami"] },
    ];
    for (const first of singles) {
      for (const second of singles) {
        if (Object.keys(first)[0] === Object.keys(second)[0]) continue;
        const other = new Set(found(second));
        expect(found({ ...first, ...second })).toEqual(found(first).filter((isbn) => other.has(isbn)));
      }
    }
  });

  it("le nombre de filtres actifs suit", () => {
    expect(activeFilterCount(EMPTY_FILTERS)).toBe(0);
    expect(activeFilterCount({ ...EMPTY_FILTERS, favorites: false, genre: ["Fantasy"], yearRange: [null, 2000] })).toBe(3);
  });
});

describe("genres proposés", () => {
  it("une seule fois chacun, dans l'ordre alphabétique français", () => {
    const books = ["Poésie", "fantasy", "Épouvante", "Fantasy", "Essai"].map((genre, index) => book(String(index), { genre }));
    const { result } = renderHook(() => useBookFilters(books, EMPTY_FILTERS));
    expect(result.current.availableGenres).toEqual(["Épouvante", "Essai", "fantasy", "Poésie"]);
  });
});
