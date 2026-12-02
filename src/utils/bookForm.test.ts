import { describe, expect, it } from "vitest";
import { EMPTY_BOOK_FORM, fieldsToForm, formToFields } from "./bookForm";

describe("formulaire de livre", () => {
  it("nettoie la saisie avant l'enregistrement", () => {
    const fields = formToFields({
      ...EMPTY_BOOK_FORM,
      title: "  One Piece ",
      authors: "Eiichirō Oda, , ",
      pageCount: "208",
      series: " One Piece",
      volume: "100 ",
      tags: "manga, aventure",
    });
    expect(fields).toMatchObject({ title: "One Piece", authors: ["Eiichirō Oda"], pageCount: 208, series: "One Piece", volume: "100", tags: ["manga", "aventure"] });
    expect(fields.publisher).toBeUndefined();
    expect(fields.libraries).toBeUndefined();
  });

  it("reprend un livre enregistré pour le modifier", () => {
    const values = fieldsToForm({ title: "Dune", authors: ["Frank Herbert"], pageCount: 928, notes: "ancienne note", readingStatus: "lu", bookType: "physique" });
    expect(values).toMatchObject({ title: "Dune", authors: "Frank Herbert", pageCount: "928", personalNote: "ancienne note" });
  });
});
