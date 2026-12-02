import { writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { createCollectionPdf, pdfText } from "./collectionPdf";

describe("export PDF", () => {
  it("ramène les caractères inconnus de la police au plus proche", () => {
    expect(pdfText("Yoshitoki Ōima")).toBe("Yoshitoki Oima");
    expect(pdfText("L’Étranger — Camus…")).toBe("L'Étranger - Camus...");
    expect(pdfText("Offert par ma sœur")).toBe("Offert par ma soeur");
    expect(pdfText("进撃の巨人 Isayama")).toBe("Isayama");
    expect(pdfText("")).toBe("-");
    expect(pdfText("a".repeat(50), 20)).toBe(`${"a".repeat(17)}...`);
  });

  it("construit un PDF lisible, sans la liste des mots-clés des catalogues", () => {
    const keywords = Array.from({ length: 30 }, (_, index) => `Mot-clé ${index}`);
    const doc = createCollectionPdf({
      jsPDF,
      autoTable: autoTable as unknown as (doc: unknown, options: Record<string, unknown>) => void,
      books: [
        { isbn: "9782355927942", title: "A silent voice. 2", authors: ["Yoshitoki Ōima"], publisher: "Ki-oon", publishedDate: "2015", categories: ["Bandes dessinées", ...keywords], readingStatus: "non_lu", libraries: ["m"], addedAt: "2026-12-02T10:00:00Z" },
        { isbn: "9782070612758", title: "Le Petit Prince", authors: ["Antoine de Saint-Exupéry"], genre: "Conte", readingStatus: "lu", personalNote: "Offert par ma sœur", addedAt: "2026-11-02T10:00:00Z" },
      ],
      libraries: [{ id: "m", name: "Manga" }],
      libraryName: "Manga",
      now: new Date("2026-12-02T12:00:00Z"),
    });
    const output = doc.output();
    expect(output).toContain("Yoshitoki Oima");
    expect(output).not.toContain("Mot-cl");
    // Aperçu à regarder à la main : KODEKS_PDF=chemin npm test
    if (process.env.KODEKS_PDF) writeFileSync(process.env.KODEKS_PDF, Buffer.from(doc.output("arraybuffer")));
  });
});
