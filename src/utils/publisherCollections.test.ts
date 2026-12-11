import { describe, expect, it } from "vitest";
import { isPublisherCollection } from "./publisherCollections";

describe("collections d'éditeur", () => {
  it("reconnaît les collections courantes", () => {
    for (const name of ["Folio junior", "Folio. Science-fiction", "Pocket", "J'ai lu", "Le Livre de poche", "Ailleurs & demain", "10/18", "Points"]) {
      expect(isPublisherCollection(name)).toBe(true);
    }
  });
  it("laisse passer les vraies séries", () => {
    for (const name of ["Dune", "Le cycle de Fondation", "One piece", "Les Cantos d'Hypérion", "Harry Potter", "The expanse", "Le problème à trois corps"]) {
      expect(isPublisherCollection(name)).toBe(false);
    }
  });
});
