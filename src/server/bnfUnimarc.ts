import type { CatalogBook } from "../types/catalog.js";
import { isPublisherCollection } from "../utils/publisherCollections.js";

/**
 * Lecture des notices BnF au format UNIMARC (SRU, `recordSchema=unimarcXchange`).
 * Ce format donne, contrairement au Dublin Core, la série et le tome (461, 225),
 * la collection (410, 225), la pagination (215) et le genre (606, 608).
 */

interface UnimarcField {
  tag: string;
  ind2: string;
  subfields: Array<{ code: string; value: string }>;
}

/** Codes de langue UNIMARC (ISO 639-2) vers les codes courts des autres sources. */
const LANGUAGE_CODES: Record<string, string> = {
  fre: "fr",
  eng: "en",
  jpn: "ja",
  ger: "de",
  spa: "es",
  ita: "it",
  por: "pt",
  dut: "nl",
  kor: "ko",
  chi: "zh",
  ara: "ar",
  rus: "ru",
};

export function decodeXml(value = ""): string {
  return value
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) =>
      String.fromCodePoint(Number.parseInt(code, 16)),
    )
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    // Marqueurs de non-classement (« ˆUne ‰aventure ») : à retirer de l'affichage.
    .replace(/[\u0088\u0089\u0098\u009c]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function parseFields(record: string): UnimarcField[] {
  const fieldPattern =
    /<mxc:datafield\s+tag="(\d{3})"\s+ind1="[^"]*"\s+ind2="([^"]*)"\s*>([\s\S]*?)<\/mxc:datafield>/g;
  const subfieldPattern = /<mxc:subfield\s+code="([^"]+)"\s*>([\s\S]*?)<\/mxc:subfield>/g;
  return [...record.matchAll(fieldPattern)].map((match) => ({
    tag: match[1],
    ind2: match[2],
    subfields: [...match[3].matchAll(subfieldPattern)]
      .map((subfield) => ({ code: subfield[1], value: decodeXml(subfield[2]) }))
      .filter((subfield) => subfield.value),
  }));
}

function fieldsWithTag(fields: UnimarcField[], tag: string): UnimarcField[] {
  return fields.filter((field) => field.tag === tag);
}

function firstSubfield(field: UnimarcField | undefined, code: string): string | undefined {
  return field?.subfields.find((subfield) => subfield.code === code)?.value;
}

function allSubfields(fields: UnimarcField[], code: string): string[] {
  return fields.flatMap((field) =>
    field.subfields.filter((subfield) => subfield.code === code).map((subfield) => subfield.value),
  );
}

function normalizeIsbn(value = ""): string {
  return value.replace(/[^0-9X]/gi, "").toUpperCase();
}

function extractRecordIsbn(fields: UnimarcField[]): string | null {
  const identifiers = [
    ...allSubfields(fieldsWithTag(fields, "010"), "a"),
    ...allSubfields(fieldsWithTag(fields, "073"), "a"),
  ]
    .map(normalizeIsbn)
    .filter((value) => value.length === 10 || value.length === 13);
  return identifiers.find((value) => value.length === 13) || identifiers[0] || null;
}

/** « tome 100 », « Vol. 5 », « 3 » → « 100 », « 5 », « 3 ». */
export function cleanVolume(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const number = value.match(/\d+/)?.[0];
  return number ? String(Number(number)) : value.trim() || undefined;
}

function buildTitle(field: UnimarcField | undefined): string | undefined {
  const main = firstSubfield(field, "a")?.replace(/^\[|\]$/g, "");
  if (!main) return undefined;
  const partNumber = firstSubfield(field, "h");
  const partTitle = firstSubfield(field, "i");
  const part = [partNumber, partTitle].filter(Boolean).join(", ");
  return part ? `${main}. ${part}` : main;
}

function formatPerson(field: UnimarcField): string | undefined {
  const lastName = firstSubfield(field, "a");
  const firstName = firstSubfield(field, "b");
  if (!lastName) return undefined;
  return [firstName, lastName].filter(Boolean).join(" ");
}

function extractAuthors(fields: UnimarcField[], titleField: UnimarcField | undefined): string[] {
  // 700/701 : auteurs principaux ; 710/711 : collectivités ; 702 (traducteurs,
  // préfaciers…) seulement si rien d'autre n'est indiqué.
  const main = ["700", "701", "710", "711"].flatMap((tag) => fieldsWithTag(fields, tag));
  const people = (main.length ? main : fieldsWithTag(fields, "702"))
    .map(formatPerson)
    .filter((value): value is string => Boolean(value));
  if (people.length) return [...new Set(people)];
  const statement = firstSubfield(titleField, "f");
  return statement ? [statement] : [];
}

function extractPublication(fields: UnimarcField[]): { publisher?: string; date?: string } {
  // 214 (règles récentes, ind2 = 0 pour l'éditeur) ou 210 (anciennes notices).
  const candidates = [
    ...fieldsWithTag(fields, "214").filter((field) => field.ind2 === "0"),
    ...fieldsWithTag(fields, "210"),
  ];
  const publisher = candidates.map((field) => firstSubfield(field, "c")).find(Boolean);
  const rawDate = candidates.map((field) => firstSubfield(field, "d")).find(Boolean);
  return { publisher, date: rawDate?.match(/\d{4}/)?.[0] || rawDate };
}

function extractPageCount(fields: UnimarcField[]): number | undefined {
  const extent = firstSubfield(fieldsWithTag(fields, "215")[0], "a");
  const pages = [...(extent?.matchAll(/(\d+)\s*(?:p\b|pages)/gi) || [])]
    .map((match) => Number(match[1]))
    .filter((value) => value > 0);
  return pages.length ? Math.max(...pages) : undefined;
}

function sameText(left: string | undefined, right: string | undefined): boolean {
  const normalize = (value = "") =>
    value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "");
  return Boolean(left && right && normalize(left) === normalize(right));
}

function extractSeries(fields: UnimarcField[]): {
  series?: string;
  volume?: string;
  collection?: string;
} {
  const seriesLink = fieldsWithTag(fields, "461")[0];
  const collectionLink = fieldsWithTag(fields, "410")[0];
  const seriesStatements = fieldsWithTag(fields, "225");

  let series = firstSubfield(seriesLink, "t");
  let volume = cleanVolume(firstSubfield(seriesLink, "v"));
  const collection = firstSubfield(collectionLink, "t") ||
    seriesStatements.map((field) => firstSubfield(field, "a")).find((value) => !sameText(value, series));

  if (!series) {
    // Sans lien 461, la mention de série 225 qui porte un numéro fait office de série.
    const numbered = seriesStatements.find(
      (field) =>
        firstSubfield(field, "v") &&
        !sameText(firstSubfield(field, "a"), collection) &&
        // « Folio junior ; 899 » est un numéro dans la collection, pas un tome.
        !isPublisherCollection(firstSubfield(field, "a")),
    );
    series = firstSubfield(numbered, "a");
    volume = cleanVolume(firstSubfield(numbered, "v"));
  }
  if (!volume) volume = cleanVolume(firstSubfield(fieldsWithTag(fields, "200")[0], "h"));

  return {
    series,
    volume,
    collection: sameText(collection, series) ? undefined : collection,
  };
}

function extractCategories(fields: UnimarcField[]): string[] {
  const subjects = ["606", "608"].flatMap((tag) => allSubfields(fieldsWithTag(fields, tag), "a"));
  return [...new Set(subjects)].slice(0, 12);
}

export function parseUnimarcRecord(record: string): CatalogBook | null {
  const fields = parseFields(record);
  const titleField = fieldsWithTag(fields, "200")[0];
  const isbn = extractRecordIsbn(fields);
  const title = buildTitle(titleField);
  if (!isbn || !title) return null;

  const { publisher, date } = extractPublication(fields);
  const { series, volume, collection } = extractSeries(fields);
  const languageCode = firstSubfield(fieldsWithTag(fields, "101")[0], "a");
  const categories = extractCategories(fields);

  return {
    isbn,
    title,
    authors: extractAuthors(fields, titleField),
    publisher,
    publishedDate: date,
    description: firstSubfield(fieldsWithTag(fields, "330")[0], "a"),
    pageCount: extractPageCount(fields),
    categories: categories.length ? categories : undefined,
    language: languageCode ? LANGUAGE_CODES[languageCode] || languageCode : undefined,
    series,
    volume,
    collection,
    coverUrls: [],
    sources: ["BnF"],
  };
}

export function parseUnimarcResponse(xml: string): CatalogBook[] {
  return [...xml.matchAll(/<srw:recordData>([\s\S]*?)<\/srw:recordData>/g)]
    .map((match) => parseUnimarcRecord(match[1]))
    .filter((book): book is CatalogBook => book !== null);
}
