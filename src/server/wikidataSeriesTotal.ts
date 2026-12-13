/**
 * Nombre total de tomes d'une série d'après Wikidata, pour montrer aussi les
 * tomes manquants après le dernier possédé (Jujutsu Kaisen : 30, Dune : 6).
 *
 * Trois requêtes légères (la recherche par nom faite dans SPARQL est trop lente) :
 * 1. l'API de recherche de Wikidata : les éléments qui portent ce nom ;
 * 2. SPARQL sur ces éléments : type, auteur et « nombre de parties de
 *    l'œuvre » (P2635) quand il est renseigné ;
 * 3. pour les plus crédibles, le rang le plus haut de leurs tomes (P179 + P1545).
 */
import { authorMatches, LITERARY_SERIES_TYPES, normalize, runSparql, USER_AGENT } from "./wikidataSeries.js";

const WIKIDATA_API_ENDPOINT = "https://www.wikidata.org/w/api.php";
const SEARCH_TIMEOUT_MS = 6_000;

/** « Série de livres » : vraie série d'un auteur, ou collection d'éditeur (vérifié par les auteurs). */
const BOOK_SERIES = "Q277759";
const MAX_TOTAL = 300;
const MAX_CANDIDATES_CHECKED = 3;

const GENERIC = new Set(["le", "la", "les", "l", "the", "a", "de", "du", "des", "d", "of", "cycle", "saga", "serie", "series", "trilogie", "trilogy", "chronicles", "chroniques"]);

function keyWords(name: string): string[] {
  const words = normalize(name).split(" ").filter(Boolean);
  const kept = words.filter((word) => !GENERIC.has(word));
  return kept.length ? kept : words;
}

/** 2 : même nom ; 1 : l'un contient l'autre mot pour mot ; 0 : sans rapport. */
export function nameScore(wanted: string, label: string): number {
  const a = keyWords(wanted).join(" ");
  const b = keyWords(label).join(" ");
  if (!a || !b) return 0;
  if (a === b) return 2;
  return ` ${a} `.includes(` ${b} `) || ` ${b} `.includes(` ${a} `) ? 1 : 0;
}

export interface SeriesTotalCandidate {
  id: string;
  label: string;
  types: string[];
  /** P2635, nombre de parties de l'œuvre. */
  parts?: number;
  authors: string[];
}

export interface SeriesMembers {
  maxOrdinal?: number;
  memberCount: number;
  memberAuthors: string[];
}

/** Identifiants des éléments Wikidata dont le libellé ou un alias correspond au nom. */
export async function searchEntityIds(name: string, fetchImpl: typeof fetch = fetch): Promise<string[]> {
  const url = new URL(WIKIDATA_API_ENDPOINT);
  url.searchParams.set("action", "wbsearchentities");
  url.searchParams.set("search", name.replace(/\s+/g, " ").trim().slice(0, 120));
  url.searchParams.set("language", "fr");
  url.searchParams.set("uselang", "fr");
  url.searchParams.set("type", "item");
  url.searchParams.set("limit", "12");
  url.searchParams.set("format", "json");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SEARCH_TIMEOUT_MS);
  try {
    const response = await fetchImpl(url, { headers: { "User-Agent": USER_AGENT }, signal: controller.signal });
    if (!response.ok) throw new Error(`Wikidata ${response.status}`);
    const json = (await response.json()) as { search?: Array<{ id?: string }> };
    return (json.search ?? []).map((item) => item.id ?? "").filter((id) => /^Q\d+$/.test(id));
  } finally {
    clearTimeout(timer);
  }
}

export function buildCandidatesQuery(ids: string[]): string {
  return `SELECT ?series ?labelFr ?labelEn ?parts
  (GROUP_CONCAT(DISTINCT ?authorName; separator="|") AS ?authors)
  (GROUP_CONCAT(DISTINCT STRAFTER(STR(?type), "entity/"); separator="|") AS ?types)
WHERE {
  VALUES ?series { ${ids.map((id) => `wd:${id}`).join(" ")} }
  ?series wdt:P31 ?type.
  OPTIONAL { ?series rdfs:label ?labelFr. FILTER(LANG(?labelFr) = "fr") }
  OPTIONAL { ?series rdfs:label ?labelEn. FILTER(LANG(?labelEn) = "en") }
  OPTIONAL { ?series wdt:P2635 ?parts. }
  OPTIONAL { ?series wdt:P50|wdt:P170 ?author. ?author rdfs:label ?authorName. FILTER(LANG(?authorName) IN ("fr", "en")) }
}
GROUP BY ?series ?labelFr ?labelEn ?parts`;
}

export function buildMembersQuery(seriesId: string): string {
  return `SELECT (MAX(?rank) AS ?maxOrdinal) (COUNT(DISTINCT ?member) AS ?members)
  (GROUP_CONCAT(DISTINCT ?authorName; separator="|") AS ?authors)
WHERE {
  ?member p:P179 ?statement. ?statement ps:P179 wd:${seriesId}.
  OPTIONAL { ?statement pq:P1545 ?ordinal. BIND(xsd:integer(?ordinal) AS ?rank) }
  OPTIONAL { ?member wdt:P50 ?author. ?author rdfs:label ?authorName. FILTER(LANG(?authorName) = "en") }
}`;
}

type Binding = Record<string, { value: string } | undefined>;

function bindings(json: unknown): Binding[] {
  return (json as { results?: { bindings?: Binding[] } })?.results?.bindings ?? [];
}

function split(value?: string): string[] {
  return value ? value.split("|").filter(Boolean) : [];
}

function positiveInteger(value?: string): number | undefined {
  const number = Number(value);
  return Number.isInteger(number) && number >= 1 && number <= MAX_TOTAL ? number : undefined;
}

export function parseCandidates(json: unknown): SeriesTotalCandidate[] {
  const byId = new Map<string, SeriesTotalCandidate>();
  for (const row of bindings(json)) {
    const id = row.series?.value.split("/").pop();
    const label = row.labelFr?.value || row.labelEn?.value;
    if (!id || !label) continue;
    const current = byId.get(id);
    const parts = positiveInteger(row.parts?.value);
    // Plusieurs valeurs de P2635 : la plus grande (la série a grandi).
    byId.set(id, {
      id,
      label,
      types: [...new Set([...(current?.types ?? []), ...split(row.types?.value)])],
      parts: Math.max(current?.parts ?? 0, parts ?? 0) || undefined,
      authors: [...new Set([...(current?.authors ?? []), ...split(row.authors?.value)])],
    });
  }
  return [...byId.values()];
}

export function parseMembers(json: unknown): SeriesMembers {
  const row = bindings(json)[0] ?? {};
  return {
    maxOrdinal: positiveInteger(row.maxOrdinal?.value),
    memberCount: Number(row.members?.value ?? 0),
    memberAuthors: split(row.authors?.value),
  };
}

/** Séries plausibles pour ce nom, de la plus proche à la moins proche. */
export function plausibleCandidates(candidates: SeriesTotalCandidate[], name: string): SeriesTotalCandidate[] {
  return candidates
    .filter((candidate) => candidate.types.some((type) => LITERARY_SERIES_TYPES.has(type) || type === BOOK_SERIES))
    .filter((candidate) => nameScore(name, candidate.label) > 0)
    .sort(
      (a, b) =>
        nameScore(name, b.label) - nameScore(name, a.label) ||
        Number(Boolean(b.parts)) - Number(Boolean(a.parts)) ||
        (b.parts ?? 0) - (a.parts ?? 0),
    );
}

/**
 * Total retenu pour une série : P2635 si Wikidata le donne, sinon le rang du
 * dernier tome (au moins deux tomes rangés). L'auteur doit correspondre, et
 * une « série de livres » à plusieurs auteurs est une collection d'éditeur.
 */
/**
 * Auteur reconnu mot pour mot (prénom compris) : un nom de famille partagé ne
 * suffit pas, « Brian Herbert » (Avant Dune) n'est pas « Frank Herbert » (Dune).
 */
function sameAuthor(bookAuthor: string, workAuthors: string[]): boolean {
  const wanted = normalize(bookAuthor).split(" ").filter((word) => word.length >= 3);
  if (!wanted.length) return authorMatches(bookAuthor, workAuthors);
  return workAuthors.some((name) => {
    const words = new Set(normalize(name).split(" "));
    return wanted.every((word) => words.has(word));
  });
}

export function totalFor(
  candidate: SeriesTotalCandidate,
  members: SeriesMembers,
  author?: string | null,
): number | undefined {
  const authors = [...candidate.authors, ...members.memberAuthors];
  if (author && !sameAuthor(author, authors)) return undefined;
  if (!author && !authors.length) return undefined;
  const literary = candidate.types.some((type) => LITERARY_SERIES_TYPES.has(type));
  if (!literary && new Set(members.memberAuthors).size > 1) return undefined;
  if (candidate.parts) return candidate.parts;
  return members.memberCount >= 2 ? members.maxOrdinal : undefined;
}

export async function findSeriesTotal(
  series: { name: string; author?: string | null },
  fetchImpl: typeof fetch = fetch,
): Promise<number | undefined> {
  if (series.name.trim().length < 2) return undefined;
  let ids = await searchEntityIds(series.name, fetchImpl);
  // « Le cycle de la Fondation » : la recherche exacte échoue, le mot utile suffit.
  const core = keyWords(series.name).join(" ");
  if (core && normalize(series.name) !== core) ids = [...new Set([...ids, ...(await searchEntityIds(core, fetchImpl))])];
  if (!ids.length) return undefined;
  const candidates = plausibleCandidates(parseCandidates(await runSparql(buildCandidatesQuery(ids), fetchImpl)), series.name);
  for (const candidate of candidates.slice(0, MAX_CANDIDATES_CHECKED)) {
    const members = parseMembers(await runSparql(buildMembersQuery(candidate.id), fetchImpl));
    const total = totalFor(candidate, members, series.author);
    if (total) return total;
  }
  return undefined;
}
