import { describe, expect, it } from "vitest";
import { booksNeedingSeries, seriesPatch } from "./seriesCompletion";

const NOW = "2026-12-11T12:00:00.000Z";

describe("complément des séries", () => {
  it("ne retient que les livres sans série ou sans tome, jamais vérifiés", () => {
    const books = [
      { isbn: "9782266034715", title: "Prélude à Fondation" },
      { isbn: "9782330082314", title: "La forêt sombre", series: "Le problème à trois corps" },
      { isbn: "9791032710838", title: "Frieren. Vol. 1" },
      { isbn: "9782070542703", title: "Le petit prince", seriesCheckedAt: NOW },
      { isbn: "manuel-123", title: "Livre saisi à la main" },
      { isbn: "9782070612369", title: "Harry Potter", series: "Folio junior", volume: "899" },
    ];
    expect(booksNeedingSeries(books).map((book) => book.title)).toEqual([
      "Prélude à Fondation",
      "La forêt sombre",
      "Harry Potter",
    ]);
  });

  it("complète sans écraser ce qui est déjà connu", () => {
    expect(
      seriesPatch(
        { isbn: "1", title: "Prélude à Fondation" },
        { isbn: "1", series: "Le cycle de la Fondation.", volume: "1", source: "BnF", checked: true },
        NOW,
      ),
    ).toEqual({ series: "Le cycle de la Fondation", volume: "1", seriesSource: "BnF", seriesCheckedAt: NOW });

    // Série déjà indiquée : seul le tome manquant est ajouté.
    expect(
      seriesPatch(
        { isbn: "2", title: "La forêt sombre", series: "Le problème à trois corps" },
        { isbn: "2", series: "trilogie du Problème à trois corps", volume: "2", source: "Wikidata", checked: true },
        NOW,
      ),
    ).toEqual({ volume: "2", seriesSource: "Wikidata", seriesCheckedAt: NOW });

    // Rien trouvé : la vérification est notée pour ne pas recommencer.
    expect(seriesPatch({ isbn: "3", title: "Cujo" }, { isbn: "3", checked: true }, NOW)).toEqual({ seriesCheckedAt: NOW });

    // Sources injoignables : rien n'est enregistré, le livre sera revérifié.
    expect(seriesPatch({ isbn: "4", title: "Cujo" }, { isbn: "4", checked: false }, NOW)).toBeNull();
  });
});

describe("nombre total de tomes", () => {
  it("cherche le total des séries jamais vérifiées, avec l'auteur le plus fréquent", async () => {
    const { seriesNeedingTotal } = await import("./seriesCompletion");
    const akutami = ["Gege Akutami"];
    const books = [
      { isbn: "1", title: "Jujutsu Kaisen. 1", authors: akutami },
      { isbn: "2", title: "Jujutsu Kaisen. 2", authors: akutami },
      { isbn: "3", title: "Frieren. 1", authors: ["Kanehito Yamada"], seriesTotalCheckedAt: NOW },
      { isbn: "4", title: "Frieren. 2", authors: ["Kanehito Yamada"] },
    ];
    expect(seriesNeedingTotal(books)).toEqual([
      expect.objectContaining({ series: "Jujutsu Kaisen", author: "Gege Akutami" }),
    ]);
  });

  it("étend les tomes manquants jusqu'au dernier tome connu", async () => {
    const { groupSeries } = await import("./collectionView");
    const [group] = groupSeries([
      { isbn: "1", title: "Fionavar", series: "La tapisserie de Fionavar", volume: "2", seriesTotal: 3 },
      { isbn: "2", title: "Fionavar", series: "La tapisserie de Fionavar", volume: "3" },
    ]);
    expect(group).toMatchObject({ total: 3, missing: [1] });
    const [ongoing] = groupSeries([
      { isbn: "1", title: "X. 1", series: "X", volume: "1", seriesTotal: 4 },
      { isbn: "2", title: "X. 2", series: "X", volume: "2" },
    ]);
    expect(ongoing).toMatchObject({ total: 4, missing: [3, 4] });
    // Total périmé (inférieur au dernier tome possédé) : ignoré.
    const [stale] = groupSeries([{ isbn: "1", title: "Y. 5", series: "Y", volume: "5", seriesTotal: 3 }]);
    expect(stale.total).toBeUndefined();
    expect(stale.missing).toEqual([1, 2, 3, 4]);
  });

  it("note la vérification même sans total trouvé", async () => {
    const { totalPatch } = await import("./seriesCompletion");
    expect(totalPatch({ series: "Dune", total: 6, checked: true }, NOW)).toEqual({ seriesTotal: 6, seriesTotalCheckedAt: NOW });
    expect(totalPatch({ series: "Ça", checked: true }, NOW)).toEqual({ seriesTotalCheckedAt: NOW });
    expect(totalPatch({ series: "Ça", checked: false }, NOW)).toBeNull();
  });
});
