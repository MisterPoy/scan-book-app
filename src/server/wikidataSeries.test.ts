import { describe, expect, it } from "vitest";
import { parseSeriesCandidates, pickSeries, searchableTitle, type WikidataSeriesCandidate } from "./wikidataSeries";

const NOVEL_SERIES = "Q1667921";
const BOOK_SERIES = "Q277759";

function candidate(partial: Partial<WikidataSeriesCandidate>): WikidataSeriesCandidate {
  return {
    workLabel: "Hypérion",
    workAuthors: ["Dan Simmons"],
    seriesId: "Q1",
    seriesLabel: "Les Cantos d'Hypérion",
    ordinal: "1",
    memberCount: 4,
    memberAuthorCount: 1,
    types: [NOVEL_SERIES],
    ...partial,
  };
}

describe("série d'après Wikidata", () => {
  it("écarte une collection d'éditeur à plusieurs auteurs", () => {
    const result = pickSeries(
      [
        candidate({ seriesId: "Q2", seriesLabel: "Sci-fi", ordinal: "67", memberCount: 5, memberAuthorCount: 2, types: [BOOK_SERIES] }),
        candidate({}),
      ],
      { title: "Hypérion", author: "Dan Simmons" },
    );
    expect(result).toEqual({ series: "Les Cantos d'Hypérion", volume: "1" });
  });

  it("refuse une œuvre homonyme d'un autre auteur", () => {
    expect(pickSeries([candidate({ workAuthors: ["Friedrich Hölderlin"] })], { title: "Hypérion", author: "Dan Simmons" })).toBeNull();
  });

  it("préfère la série la plus complète quand l'œuvre en a plusieurs", () => {
    const result = pickSeries(
      [
        candidate({ workLabel: "Fondation", workAuthors: ["Isaac Asimov"], seriesId: "Q3", seriesLabel: "Foundation Trilogy", ordinal: "1", memberCount: 3 }),
        candidate({ workLabel: "Fondation", workAuthors: ["Isaac Asimov"], seriesId: "Q4", seriesLabel: "Cycle de Fondation", ordinal: "3", memberCount: 7 }),
      ],
      { title: "Fondation", author: "Isaac Asimov" },
    );
    expect(result).toEqual({ series: "Cycle de Fondation", volume: "3" });
  });

  it("n'invente pas de tome quand le titre convient à plusieurs livres de la série", () => {
    const books = [1, 2, 3].map((n) =>
      candidate({ workLabel: `1Q84 Livre ${n}`, workAuthors: ["Haruki Murakami"], seriesLabel: "1Q84", ordinal: String(n) }),
    );
    expect(pickSeries(books, { title: "1Q84", author: "Haruki Murakami" })).toEqual({ series: "1Q84", volume: undefined });
    expect(pickSeries(books, { title: "1Q84. Livre 2", author: "Haruki Murakami" })).toEqual({ series: "1Q84", volume: "2" });
  });

  it("lit la réponse SPARQL et nettoie le titre cherché", () => {
    const json = {
      results: {
        bindings: [
          {
            workLabel: { value: "La Forêt sombre" },
            authorNames: { value: "Liu Cixin" },
            series: { value: "http://www.wikidata.org/entity/Q9" },
            seriesFr: { value: "trilogie du Problème à trois corps" },
            ord: { value: "2" },
            types: { value: "Q1667921|Q13593966" },
            members: { value: "4" },
            memberAuthors: { value: "1" },
          },
          { series: { value: "http://www.wikidata.org/entity/Q10" } },
        ],
      },
    };
    expect(parseSeriesCandidates(json)).toEqual([
      expect.objectContaining({ seriesId: "Q9", seriesLabel: "trilogie du Problème à trois corps", ordinal: "2", types: ["Q1667921", "Q13593966"] }),
    ]);
    expect(searchableTitle('Le "Messie" de Dune : roman [Texte imprimé]')).toBe("Le Messie de Dune");
  });
});
