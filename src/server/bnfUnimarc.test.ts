import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { cleanVolume, parseUnimarcResponse } from "./bnfUnimarc";

// Notices réelles du catalogue BnF (SRU, recordSchema=unimarcXchange), 01/12/2026.
function fixture(name: string): string {
  return readFileSync(resolve(process.cwd(), "src/server/__fixtures__", name), "utf8");
}

describe("notices BnF en UNIMARC", () => {
  it("lit la série, le tome, la collection et la pagination d'un manga", () => {
    const [book] = parseUnimarcResponse(fixture("bnf-one-piece-100.xml"));
    expect(book).toMatchObject({
      isbn: "9782344049020",
      title: "Le fluide royal",
      authors: ["Eiichirō Oda"],
      publisher: "Glénat",
      publishedDate: "2021",
      pageCount: 190,
      language: "fr",
      series: "One piece",
      volume: "100",
      collection: "Shonen manga",
      sources: ["BnF"],
    });
    expect(book.description).toContain("Luffy");
  });

  it("retire les marqueurs de non-classement et lit une BD ancienne (210)", () => {
    const [book] = parseUnimarcResponse(fixture("bnf-asterix-1.xml"));
    expect(book.title).toBe("Astérix le Gaulois");
    expect(book.series).toBe("Une aventure d'Astérix");
    expect(book.volume).toBe("1");
    expect(book.authors.length).toBeGreaterThan(0);
    expect(book.publisher).toBeTruthy();
    expect(book.series).not.toMatch(/[\u0088\u0089]/);
  });

  it("se replie sur la mention de série 225 et sur le numéro de partie 200 $h", () => {
    const xml = `<srw:recordData><mxc:record>
      <mxc:datafield tag="010" ind1=" " ind2=" "><mxc:subfield code="a">979-10-327-2422-4</mxc:subfield></mxc:datafield>
      <mxc:datafield tag="200" ind1="1" ind2=" "><mxc:subfield code="a">Phantom busters</mxc:subfield><mxc:subfield code="h">5</mxc:subfield></mxc:datafield>
      <mxc:datafield tag="214" ind1=" " ind2="0"><mxc:subfield code="c">Ki-oon</mxc:subfield><mxc:subfield code="d">DL 2026</mxc:subfield></mxc:datafield>
      <mxc:datafield tag="225" ind1="0" ind2=" "><mxc:subfield code="a">Seinen</mxc:subfield></mxc:datafield>
      <mxc:datafield tag="700" ind1=" " ind2="|"><mxc:subfield code="a">Neoshoco</mxc:subfield></mxc:datafield>
    </mxc:record></srw:recordData>`;
    const [book] = parseUnimarcResponse(xml);
    expect(book).toMatchObject({
      isbn: "9791032724224",
      title: "Phantom busters. 5",
      authors: ["Neoshoco"],
      publishedDate: "2026",
      volume: "5",
      collection: "Seinen",
    });
    expect(book.series).toBeUndefined();
  });

  it("ignore une notice sans ISBN", () => {
    const xml = `<srw:recordData><mxc:datafield tag="200" ind1="1" ind2=" "><mxc:subfield code="a">Sans ISBN</mxc:subfield></mxc:datafield></srw:recordData>`;
    expect(parseUnimarcResponse(xml)).toEqual([]);
  });

  it("nettoie les numéros de tome", () => {
    expect(cleanVolume("tome 100")).toBe("100");
    expect(cleanVolume("Vol. 05")).toBe("5");
    expect(cleanVolume("hors-série")).toBe("hors-série");
    expect(cleanVolume(undefined)).toBeUndefined();
  });
});
