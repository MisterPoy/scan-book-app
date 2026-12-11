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
