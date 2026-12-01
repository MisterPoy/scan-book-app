import { afterEach, describe, expect, it, vi } from "vitest";
import {
  addFallbackCovers,
  mergeCatalogResults,
  searchBnf,
} from "./catalogProviders";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("catalog providers", () => {
  it("parse une notice BnF et ne conserve qu'une couverture réellement disponible", async () => {
    const xml = `<?xml version="1.0"?>
      <srw:searchRetrieveResponse xmlns:srw="http://www.loc.gov/zing/srw/">
        <srw:records><srw:record><srw:recordData>
          <mxc:record format="UNIMARC">
            <mxc:datafield tag="010" ind1=" " ind2=" "><mxc:subfield code="a">979-10-327-2422-4</mxc:subfield></mxc:datafield>
            <mxc:datafield tag="200" ind1="1" ind2=" "><mxc:subfield code="a">Phantom busters</mxc:subfield><mxc:subfield code="h">5</mxc:subfield></mxc:datafield>
            <mxc:datafield tag="214" ind1=" " ind2="0"><mxc:subfield code="c">Ki-oon</mxc:subfield><mxc:subfield code="d">2026</mxc:subfield></mxc:datafield>
            <mxc:datafield tag="608" ind1=" " ind2=" "><mxc:subfield code="a">Mangas</mxc:subfield></mxc:datafield>
            <mxc:datafield tag="700" ind1=" " ind2="|"><mxc:subfield code="a">Neoshoco</mxc:subfield></mxc:datafield>
          </mxc:record>
        </srw:recordData></srw:record></srw:records>
      </srw:searchRetrieveResponse>`;
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(xml, { status: 200, headers: { "Content-Type": "text/xml" } }))
      .mockResolvedValueOnce(new Response("image", { status: 200, headers: { "Content-Type": "image/jpeg" } }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await searchBnf({ mode: "isbn", isbn: "9791032724224" }, 5);
    expect(String(fetchMock.mock.calls[0][0])).toContain("recordSchema=unimarcXchange");

    expect(result.status.status).toBe("ok");
    expect(result.books[0]).toMatchObject({
      isbn: "9791032724224",
      title: "Phantom busters. 5",
      authors: ["Neoshoco"],
      coverSource: "BnF",
    });
    expect(result.books[0]?.thumbnail).toContain("openapi.bnf.fr");
  });

  it("fusionne les champs et les couvertures par ISBN sans perdre les sources", () => {
    const books = mergeCatalogResults([
      {
        status: { source: "BnF", status: "ok" },
        books: [{
          isbn: "9780000000001",
          title: "Titre français",
          authors: ["Auteur"],
          publisher: "Éditeur",
          coverUrls: ["https://bnf.test/cover.jpg"],
          thumbnail: "https://bnf.test/cover.jpg",
          sources: ["BnF"],
          coverSource: "BnF",
        }],
      },
      {
        status: { source: "Google Books", status: "ok" },
        books: [{
          isbn: "9780000000001",
          title: "Other title",
          authors: [],
          description: "Description complémentaire",
          coverUrls: ["https://google.test/cover.jpg"],
          thumbnail: "https://google.test/cover.jpg",
          sources: ["Google Books"],
          coverSource: "Google Books",
        }],
      },
    ]);

    expect(books).toHaveLength(1);
    expect(books[0]).toMatchObject({
      title: "Titre français",
      publisher: "Éditeur",
      description: "Description complémentaire",
      sources: ["BnF", "Google Books"],
      coverUrls: ["https://bnf.test/cover.jpg", "https://google.test/cover.jpg"],
    });
  });

  it("cherche une couverture de secours par ISBN, Open Library puis BnF", async () => {
    const fetchMock = vi.fn(async (url: string | URL) => {
      const address = String(url);
      if (address.includes("9780000000002")) {
        return new Response("", { status: 404 });
      }
      if (address.includes("covers.openlibrary.org") && address.includes("9780000000001")) {
        return new Response("image", { status: 200, headers: { "Content-Type": "image/jpeg" } });
      }
      if (address.includes("openapi.bnf.fr") && address.includes("9780000000003")) {
        return new Response("image", { status: 200, headers: { "Content-Type": "image/jpeg" } });
      }
      return new Response("", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const books = await addFallbackCovers([
      { isbn: "9780000000001", title: "A", authors: [], coverUrls: [], sources: ["Google Books"] },
      { isbn: "9780000000002", title: "B", authors: [], coverUrls: [], sources: ["Open Library"] },
      { isbn: "9780000000003", title: "C", authors: [], coverUrls: [], sources: ["Open Library"] },
      { isbn: "9780000000004", title: "D", authors: [], coverUrls: [], sources: ["BnF"] },
      {
        isbn: "9780000000005",
        title: "E",
        authors: [],
        thumbnail: "https://deja.test/e.jpg",
        coverUrls: ["https://deja.test/e.jpg"],
        sources: ["BnF"],
      },
    ]);

    expect(books[0]).toMatchObject({ coverSource: "Open Library" });
    expect(books[0]?.thumbnail).toContain("default=false");
    expect(books[1]?.thumbnail).toBeUndefined();
    expect(books[2]).toMatchObject({ coverSource: "BnF" });
    expect(books[3]?.thumbnail).toBeUndefined();
    expect(books[4]?.thumbnail).toBe("https://deja.test/e.jpg");
    // La BnF n'est pas réinterrogée pour une notice qui en vient déjà.
    expect(fetchMock.mock.calls.some(([url]) =>
      String(url).includes("openapi.bnf.fr") && String(url).includes("9780000000004"),
    )).toBe(false);
  });

  it("borne le nombre de couvertures de secours cherchées", async () => {
    const fetchMock = vi.fn(async () => new Response("", { status: 404 }));
    vi.stubGlobal("fetch", fetchMock);

    await addFallbackCovers(
      Array.from({ length: 20 }, (_, index) => ({
        isbn: `97800000001${String(index).padStart(2, "0")}`,
        title: `Livre ${index}`,
        authors: [],
        coverUrls: [],
        sources: ["BnF" as const],
      })),
      3,
    );

    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
