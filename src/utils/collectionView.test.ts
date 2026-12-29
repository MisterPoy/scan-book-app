import { describe, expect, it } from "vitest";
import { isFavoritesName, matchesCollectionQuery, readingStats, sortBooks, sortableTitle } from "./collectionView";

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

describe("tri par année", () => {
  it("lit l'année dans toutes les écritures de date, sans date en dernier", () => {
    const shelf = [
      { isbn: "sans", title: "A" },
      { isbn: "1998", title: "B", publishedDate: "March 3, 1998" },
      { isbn: "2020", title: "C", publishedDate: "DL 2020" },
      { isbn: "2012", title: "D", publishedDate: "2012-05" },
    ];
    expect(sortBooks(shelf, "year").map((book) => book.isbn)).toEqual(["2020", "2012", "1998", "sans"]);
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

  it("accepte un ISBN avec tirets, « oe » pour « œ » et les deux apostrophes", () => {
    const book = { isbn: "9782264057891", title: "Sœurs d’aujourd’hui", authors: ["Haruki Murakami"] };
    expect(matchesCollectionQuery(book, "978-2-264-05789-1")).toBe(true);
    expect(matchesCollectionQuery(book, "978 2 264")).toBe(true);
    expect(matchesCollectionQuery(book, "978-2-07")).toBe(false);
    expect(matchesCollectionQuery(book, "soeurs")).toBe(true);
    expect(matchesCollectionQuery(book, "sœurs d'aujourd'hui")).toBe(true);
  });

  it("reconnaît un nom de bibliothèque qui se confond avec les coups de cœur", () => {
    for (const name of ["Coups de coeur", "coup de cœur", "Mes coups de cœur"]) expect(isFavoritesName(name)).toBe(true);
    for (const name of ["SF", "Coeur de pirate", "Coups de coeur 2025"]) expect(isFavoritesName(name)).toBe(false);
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

  it("lit « Livre 3 », les chiffres romains et un sous-titre après le tome", async () => {
    const { seriesFromTitle } = await import("./collectionView");
    expect(seriesFromTitle("1Q84. Livre 3, [Octobre-décembre]")).toEqual({ series: "1Q84", volume: "3" });
    expect(seriesFromTitle("Harry Potter, tome 1 : À l'école des sorciers")).toEqual({ series: "Harry Potter", volume: "1" });
    expect(seriesFromTitle("Les Misérables, tome IV")).toEqual({ series: "Les Misérables", volume: "4" });
    expect(seriesFromTitle("Le Livre de la jungle")).toBeNull();
    // Formes relevées dans une vraie collection (décembre 2026).
    expect(seriesFromTitle("Dune - Tome 2 Le Messie de Dune")).toEqual({ series: "Dune", volume: "2" });
    expect(seriesFromTitle("Les Cantos d'Hypérion - Tome 2 La Chute d'Hypérion - Édition collector")).toEqual({
      series: "Les Cantos d'Hypérion",
      volume: "2",
    });
    expect(seriesFromTitle("Ça (Ça, Tome 2)")).toEqual({ series: "Ça", volume: "2" });
    expect(seriesFromTitle("Destination : Vide (Le Programme Conscience, Tome 1)")).toEqual({
      series: "Le Programme Conscience",
      volume: "1",
    });
    expect(seriesFromTitle("Archives du Monde des Sorciers (Volume 1)")).toEqual({ series: "Archives du Monde des Sorciers", volume: "1" });
    expect(seriesFromTitle("Avant Dune : tome 01 - La maison des Atreides")).toEqual({ series: "Avant Dune", volume: "1" });
    expect(seriesFromTitle("Le Soldat Chamane - 6 - Le Renegat")).toEqual({ series: "Le Soldat Chamane", volume: "6" });
    expect(seriesFromTitle("Le Livre Malazéen des Glorieux Défunts, Tome 1 : Les jardins de la lune")).toEqual({
      series: "Le Livre Malazéen des Glorieux Défunts",
      volume: "1",
    });
    expect(seriesFromTitle("Back to Paese. 2, Un nouvel hiver")).toEqual({ series: "Back to Paese", volume: "2" });
    expect(seriesFromTitle("Le vol du bourdon")).toBeNull();
    expect(seriesFromTitle("Blade Runner - 2049")).toBeNull();
    expect(seriesFromTitle("Mon livre 2 fois lu")).toBeNull();
  });

  it("réunit les noms d'une même série donnés par des catalogues différents", async () => {
    const { groupSeries, matchesCollectionQuery } = await import("./collectionView");
    const simmons = ["Dan Simmons"];
    const herbert = ["Frank Herbert"];
    const shelf = [
      { isbn: "h1", title: "Hypérion", series: "Hypérion.", volume: "[1]", authors: simmons },
      { isbn: "h2", title: "La chute d'Hypérion", series: "Le cycle d'Hypérion", volume: "2", authors: simmons },
      { isbn: "h4", title: "Les feux de l'Éden", series: "Les Cantos d'Hypérion", volume: "4", authors: simmons },
      { isbn: "d1", title: "Dune", series: "Dune chronicles", volume: "1", authors: herbert },
      { isbn: "d3", title: "Les enfants de Dune", series: "Dune", volume: "3", authors: herbert },
      // Mots contenus mais autre auteur : pas fusionnée avec Dune.
      { isbn: "x", title: "Dune, la BD", series: "Dune la BD", volume: "1", authors: ["Autre Auteur"] },
    ];
    const groups = groupSeries(shelf);
    const hyperion = groups.find((group) => group.series === "Hypérion");
    expect(hyperion).toMatchObject({ volumes: [1, 2, 4], missing: [3] });
    expect(hyperion?.books.map((book) => book.isbn)).toEqual(["h1", "h2", "h4"]);
    const dune = groups.find((group) => group.books.some((book) => book.isbn === "d1"));
    expect(dune).toMatchObject({ series: "Dune", missing: [2] });
    // Ouvrir la série retrouve toutes ses éditions, quel que soit leur nom.
    expect(shelf.filter((book) => matchesCollectionQuery(book, "Hypérion")).map((book) => book.isbn)).toEqual(["h1", "h2", "h4"]);
    expect(matchesCollectionQuery(shelf[0], "Le cycle d'Hypérion")).toBe(true);
    // À égalité, la forme accentuée l'emporte.
    const stephenKing = ["Stephen King"];
    const ca = groupSeries([
      { isbn: "c1", title: "Ca - tome 1", authors: stephenKing },
      { isbn: "c2", title: "Ça (Ça, Tome 2)", authors: stephenKing },
    ]);
    expect(ca[0]).toMatchObject({ series: "Ça", volumes: [1, 2] });
    // Même nom de famille, autre auteur : « Avant Dune » reste à part.
    const dunes = groupSeries([
      { isbn: "d1", title: "Dune", series: "Dune", volume: "1", authors: ["Frank Herbert"] },
      { isbn: "d2", title: "Dune - Tome 2 Le Messie de Dune", authors: ["Frank Herbert"] },
      { isbn: "a1", title: "Avant Dune : tome 01 - La maison des Atreides", authors: ["Brian Herbert", "Kevin J. Anderson"] },
      { isbn: "a2", title: "Avant Dune : tome 02 - La maison Harkonnen", authors: ["Brian Herbert", "Kevin J. Anderson"] },
    ]);
    expect(dunes.map((group) => [group.series, group.books.length])).toEqual([["Avant Dune", 2], ["Dune", 2]]);
  });
});
