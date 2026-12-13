import { describe, expect, it } from "vitest";
import { nameScore, parseCandidates, plausibleCandidates, totalFor, type SeriesTotalCandidate } from "./wikidataSeriesTotal";

const row = (id: string, label: string, types: string, extra: Record<string, string> = {}) => ({
  series: { value: `http://www.wikidata.org/entity/${id}` },
  labelFr: { value: label },
  types: { value: types },
  ...Object.fromEntries(Object.entries(extra).map(([key, value]) => [key, { value }])),
});

describe("nombre total de tomes (Wikidata)", () => {
  it("compare les noms sans les mots génériques", () => {
    expect(nameScore("Le cycle de la Fondation", "Fondation")).toBe(2);
    expect(nameScore("Jujutsu kaisen", "Jujutsu Kaisen 0")).toBe(1);
    expect(nameScore("Dune", "Frieren")).toBe(0);
  });

  it("garde la plus grande valeur de P2635 et écarte les éléments qui ne sont pas des séries", () => {
    const candidates = parseCandidates({
      results: {
        bindings: [
          row("Q1", "Jujutsu Kaisen", "Q21198342", { parts: "28", authors: "Gege Akutami" }),
          row("Q1", "Jujutsu Kaisen", "Q21198342", { parts: "30", authors: "Gege Akutami" }),
          row("Q2", "Jujutsu Kaisen", "Q1107"),
          row("Q3", "Jujutsu Kaisen 0", "Q21198342", { parts: "1" }),
        ],
      },
    });
    expect(candidates.find((candidate) => candidate.id === "Q1")?.parts).toBe(30);
    expect(plausibleCandidates(candidates, "Jujutsu kaisen").map((candidate) => candidate.id)).toEqual(["Q1", "Q3"]);
  });

  it("vérifie l'auteur et se rabat sur le rang le plus haut des tomes", () => {
    const dune: SeriesTotalCandidate = { id: "Q1", label: "Dune", types: ["Q1667921"], authors: [] };
    const members = { maxOrdinal: 6, memberCount: 6, memberAuthors: ["Frank Herbert"] };
    expect(totalFor(dune, members, "Frank Herbert")).toBe(6);
    expect(totalFor(dune, members, "Brian Herbert")).toBeUndefined();
    expect(totalFor({ ...dune, parts: 7 }, members, "Frank Herbert")).toBe(7);
    // Collection d'éditeur (plusieurs auteurs, type « série de livres ») : pas un total de série.
    const collection = { ...dune, types: ["Q277759"] };
    expect(totalFor(collection, { ...members, memberAuthors: ["A", "B"] }, "A")).toBeUndefined();
  });
});
