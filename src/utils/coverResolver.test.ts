import { describe, expect, it, vi } from "vitest";

// Évite de charger Firebase dans ce test.
vi.mock("./bookApi", () => ({ fetchBookMetadata: vi.fn() }));
import { coverSkin, isUsableIsbn, readCachedCover } from "./coverResolver";

describe("recherche de couverture", () => {
  it("reconnaît un ISBN exploitable", () => {
    expect(isUsableIsbn("9782070612758")).toBe(true);
    expect(isUsableIsbn("207061275X")).toBe(true);
    expect(isUsableIsbn("manuel-123")).toBe(false);
    expect(isUsableIsbn(undefined)).toBe(false);
  });

  it("garde une couverture trouvée 30 jours et une absence 7 jours", () => {
    const now = Date.UTC(2026, 11, 1);
    const day = 24 * 60 * 60 * 1000;
    const cache = {
      found: { url: "https://exemple.fr/c.jpg", at: now - 20 * day },
      oldFound: { url: "https://exemple.fr/c.jpg", at: now - 31 * day },
      missing: { url: null, at: now - 3 * day },
      oldMissing: { url: null, at: now - 8 * day },
    };
    expect(readCachedCover("found", cache, now)).toBe("https://exemple.fr/c.jpg");
    expect(readCachedCover("oldFound", cache, now)).toBeUndefined();
    expect(readCachedCover("missing", cache, now)).toBeNull();
    expect(readCachedCover("oldMissing", cache, now)).toBeUndefined();
    expect(readCachedCover("inconnu", cache, now)).toBeUndefined();
  });

  it("retente une recherche interrompue après six heures seulement", () => {
    const now = Date.UTC(2026, 11, 2);
    const hour = 60 * 60 * 1000;
    const cache = {
      recent: { url: null, at: now - 2 * hour, retry: true },
      old: { url: null, at: now - 7 * hour, retry: true },
    };
    expect(readCachedCover("recent", cache, now)).toBeNull();
    expect(readCachedCover("old", cache, now)).toBeUndefined();
  });

  it("donne toujours les mêmes couleurs à un même titre", () => {
    expect(coverSkin("Dune")).toEqual(coverSkin("Dune"));
    const skins = new Set(["Dune", "Ça", "Les Misérables", "Hypérion", "One Piece", "Astérix"].map((t) => coverSkin(t).background));
    expect(skins.size).toBeGreaterThan(2);
  });
});
