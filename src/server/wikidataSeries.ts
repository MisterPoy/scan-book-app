/**
 * Série et rang d'une œuvre d'après Wikidata (propriétés P179 « fait partie de
 * la série » et P1545 « rang »). Sert quand la notice du catalogue n'indique pas
 * la série : la BnF l'omet souvent pour la science-fiction de poche
 * (« Fondation » chez Folio SF, « Le Messie de Dune »…).
 *
 * Gratuit, sans clé. Règle d'usage du service : un User-Agent identifiable et
 * peu de requêtes simultanées.
 */

const WIKIDATA_SPARQL_ENDPOINT = "https://query.wikidata.org/sparql";
const WIKIDATA_TIMEOUT_MS = 8_000;
export const USER_AGENT = "Kodeks/1.0 (https://scan-book-app.vercel.app; bibliothèque personnelle)";

/** Types Wikidata d'une vraie suite d'œuvres (et non d'une collection d'éditeur). */
export const LITERARY_SERIES_TYPES = new Set([
  "Q1667921", // suite romanesque
  "Q13593966", // trilogie littéraire
  "Q7725310", // série d'œuvres de création
  "Q14406742", // série de bandes dessinées
  "Q21198342", // série de mangas
]);

export interface WikidataSeriesCandidate {
  workLabel: string;
  workAuthors: string[];
  seriesId: string;
  seriesLabel: string;
  ordinal?: string;
  memberCount: number;
  memberAuthorCount: number;
  types: string[];
}

export interface WikidataSeriesMatch {
  series: string;
  volume?: string;
}

export function normalize(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

/** Titre cherché : sans sous-titre ni mention entre crochets, assez court pour la recherche d'entités. */
export function searchableTitle(title: string): string {
  return title
    .replace(/\[[^\]]*\]/g, " ")
    .split(/\s[:/]\s|\s[–—]\s/)[0]
    .replace(/["\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
}

export function buildSeriesQuery(title: string): string {
  // L'API de recherche d'entités trouve l'œuvre par son libellé ou un alias,
  // en français ; 30 résultats car « Fondation » désigne aussi bien d'autres choses.
  return `SELECT ?work ?workLabel ?series ?seriesFr ?seriesEn ?ord
  (GROUP_CONCAT(DISTINCT ?authorName; separator="|") AS ?authorNames)
  (GROUP_CONCAT(DISTINCT STRAFTER(STR(?type), "entity/"); separator="|") AS ?types)
  (COUNT(DISTINCT ?member) AS ?members) (COUNT(DISTINCT ?memberAuthor) AS ?memberAuthors)
WHERE {
  SERVICE wikibase:mwapi {
    bd:serviceParam wikibase:api "EntitySearch"; wikibase:endpoint "www.wikidata.org";
      mwapi:search "${title}"; mwapi:language "fr"; mwapi:limit "30".
    ?work wikibase:apiOutputItem mwapi:item.
  }
  ?work p:P179 ?statement. ?statement ps:P179 ?series.
  OPTIONAL { ?statement pq:P1545 ?ord. }
  OPTIONAL { ?work wdt:P50 ?author. ?author rdfs:label ?authorName. FILTER(LANG(?authorName) IN ("fr", "en")) }
  OPTIONAL { ?work rdfs:label ?workLabel. FILTER(LANG(?workLabel) = "fr") }
  OPTIONAL { ?series rdfs:label ?seriesFr. FILTER(LANG(?seriesFr) = "fr") }
  OPTIONAL { ?series rdfs:label ?seriesEn. FILTER(LANG(?seriesEn) = "en") }
  OPTIONAL { ?series wdt:P31 ?type. }
  OPTIONAL { ?member wdt:P179 ?series. OPTIONAL { ?member wdt:P50 ?memberAuthor. } }
}
GROUP BY ?work ?workLabel ?series ?seriesFr ?seriesEn ?ord
LIMIT 60`;
}

interface SparqlBinding {
  [name: string]: { value: string } | undefined;
}

export function parseSeriesCandidates(json: unknown): WikidataSeriesCandidate[] {
  const bindings = (json as { results?: { bindings?: SparqlBinding[] } })?.results?.bindings ?? [];
  return bindings
    .map((row): WikidataSeriesCandidate | null => {
      const seriesLabel = row.seriesFr?.value || row.seriesEn?.value;
      const seriesId = row.series?.value.split("/").pop();
      if (!seriesLabel || !seriesId || /^Q\d+$/.test(seriesLabel)) return null;
      const split = (value?: string) => (value ? value.split("|").filter(Boolean) : []);
      return {
        workLabel: row.workLabel?.value ?? "",
        workAuthors: split(row.authorNames?.value),
        seriesId,
        seriesLabel,
        ordinal: row.ord?.value,
        memberCount: Number(row.members?.value ?? 0),
        memberAuthorCount: Number(row.memberAuthors?.value ?? 0),
        types: split(row.types?.value),
      };
    })
    .filter((candidate): candidate is WikidataSeriesCandidate => candidate !== null);
}

export function authorMatches(bookAuthor: string, workAuthors: string[]): boolean {
  const wanted = normalize(bookAuthor).split(" ").filter((word) => word.length >= 3);
  if (!wanted.length) return true;
  return workAuthors.some((name) => {
    const words = new Set(normalize(name).split(" "));
    return wanted.some((word) => words.has(word));
  });
}

function titleScore(title: string, workLabel: string): number {
  const wanted = normalize(title);
  const label = normalize(workLabel);
  if (!label) return 0;
  if (label === wanted) return 3;
  if (label.startsWith(wanted) || wanted.startsWith(label)) return 2;
  return 1;
}

function cleanOrdinal(ordinal: string | undefined): string | undefined {
  const match = ordinal?.match(/^\s*(\d{1,3})\s*$/);
  return match ? String(Number(match[1])) : undefined;
}

/**
 * Choisit la série la plus crédible :
 * - l'œuvre doit avoir l'auteur du livre (homonymes écartés) ;
 * - une « série de livres » à plusieurs auteurs est une collection d'éditeur
 *   (« Sci-fi », « Ailleurs et demain ») : écartée ;
 * - puis le libellé le plus proche du titre, une vraie suite romanesque, et la
 *   série la plus complète (« Cycle de Fondation » plutôt que « Foundation Trilogy »).
 */
export function pickSeries(
  candidates: WikidataSeriesCandidate[],
  book: { title: string; author?: string | null },
): WikidataSeriesMatch | null {
  const plausible = candidates.filter((candidate) => {
    if (book.author && !authorMatches(book.author, candidate.workAuthors)) return false;
    if (!book.author && titleScore(book.title, candidate.workLabel) < 3) return false;
    const literary = candidate.types.some((type) => LITERARY_SERIES_TYPES.has(type));
    return literary || candidate.memberAuthorCount <= 1;
  });
  if (!plausible.length) return null;
  const best = [...plausible].sort(
    (a, b) =>
      titleScore(book.title, b.workLabel) - titleScore(book.title, a.workLabel) ||
      Number(b.types.some((type) => LITERARY_SERIES_TYPES.has(type))) -
        Number(a.types.some((type) => LITERARY_SERIES_TYPES.has(type))) ||
      Number(Boolean(cleanOrdinal(b.ordinal))) - Number(Boolean(cleanOrdinal(a.ordinal))) ||
      b.memberCount - a.memberCount,
  )[0];
  // « 1Q84 » seul ressemble autant aux livres 1, 2 et 3 : série sûre, tome inconnu.
  const bestScore = titleScore(book.title, best.workLabel);
  const ordinals = new Set(
    plausible
      .filter((candidate) => candidate.seriesId === best.seriesId && titleScore(book.title, candidate.workLabel) === bestScore)
      .map((candidate) => cleanOrdinal(candidate.ordinal))
      .filter(Boolean),
  );
  return { series: best.seriesLabel, volume: ordinals.size > 1 ? undefined : cleanOrdinal(best.ordinal) };
}

/**
 * Exécute une requête SPARQL sur Wikidata et renvoie le JSON. Le service a des
 * ratés passagers (une requête d'une demi-seconde reste parfois bloquée) : une
 * seconde tentative suit un échec.
 */
export async function runSparql(query: string, fetchImpl: typeof fetch = fetch): Promise<unknown> {
  try {
    return await runSparqlOnce(query, fetchImpl);
  } catch {
    return runSparqlOnce(query, fetchImpl);
  }
}

async function runSparqlOnce(query: string, fetchImpl: typeof fetch): Promise<unknown> {
  const url = new URL(WIKIDATA_SPARQL_ENDPOINT);
  url.searchParams.set("format", "json");
  url.searchParams.set("query", query);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), WIKIDATA_TIMEOUT_MS);
  try {
    const response = await fetchImpl(url, {
      headers: { Accept: "application/sparql-results+json", "User-Agent": USER_AGENT },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`Wikidata ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function findSeriesOnWikidata(
  book: { title: string; author?: string | null },
  fetchImpl: typeof fetch = fetch,
): Promise<WikidataSeriesMatch | null> {
  const title = searchableTitle(book.title);
  if (title.length < 2) return null;
  return pickSeries(parseSeriesCandidates(await runSparql(buildSeriesQuery(title), fetchImpl)), book);
}
