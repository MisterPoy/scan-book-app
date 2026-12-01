import { describe, expect, it } from "vitest";
import { detectIsbn, languageLabel, readableIsbn, yearOf } from "./searchQuery";

describe("barre de recherche unique", () => {
  it("reconnaît un ISBN-13, avec ou sans tirets", () => {
    expect(detectIsbn("9782266320481")).toBe("9782266320481");
    expect(detectIsbn(" 978-2-266-32048-1 ")).toBe("9782266320481");
  });

  it("reconnaît un ISBN-10 valide, y compris avec X", () => {
    expect(detectIsbn("2070612759")).toBe("2070612759");
    expect(detectIsbn("080442957X")).toBe("080442957X");
    expect(detectIsbn("2070612758")).toBeNull();
  });

  it("laisse un titre ou un nombre ordinaire en recherche texte", () => {
    expect(detectIsbn("Dune")).toBeNull();
    expect(detectIsbn("1984")).toBeNull();
    expect(detectIsbn("One Piece 100")).toBeNull();
  });
});

describe("affichage des fiches", () => {
  it("écrit la langue en clair", () => {
    expect(languageLabel("fre")).toBe("Français");
    expect(languageLabel("FR")).toBe("Français");
    expect(languageLabel("en-GB")).toBe("Anglais");
    expect(languageLabel("tlh")).toBe("TLH");
    expect(languageLabel(undefined)).toBeUndefined();
  });

  it("donne l'année et un ISBN lisible", () => {
    expect(yearOf("2021-03-04")).toBe("2021");
    expect(yearOf("DL 1999")).toBe("1999");
    expect(readableIsbn("9782266320481")).toBe("978 226 632 0481");
  });
});
