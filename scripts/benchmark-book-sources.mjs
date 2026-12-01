import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const BNF_SRU_ENDPOINT = "https://catalogue.bnf.fr/api/SRU";
const BNF_COVER_ENDPOINT =
  "https://openapi.bnf.fr/couverture/image/image/recupererImage";
const GOOGLE_BOOKS_ENDPOINT = "https://www.googleapis.com/books/v1/volumes";
const OPEN_LIBRARY_ENDPOINT = "https://openlibrary.org/api/books";
const USER_AGENT = "KodeksCatalogBenchmark/1.0 (https://github.com/; catalog benchmark)";
const TARGET_PER_CATEGORY = 20;
const OUTPUT_DIR = resolve("benchmark-results");

const categories = [
  {
    id: "manga",
    label: "Mangas",
    query:
      '((bib.subject all "manga") or (bib.publisher any "Pika Ki-oon Kurokawa Kana")) and (bib.language any "fre") and (bib.publicationdate >= "2020") and (bib.doctype any "a") sortBy Dat/sort.descending',
  },
  {
    id: "bd",
    label: "BD et romans graphiques",
    query:
      '(bib.set any "youth") and (bib.subject adj "bande dessinee") and (bib.language any "fre") and (bib.publicationdate >= "2020") and (bib.doctype any "a") sortBy Dat/sort.descending',
  },
  {
    id: "romans",
    label: "Romans",
    query:
      '(bib.subject all "roman") and (bib.language any "fre") and (bib.publicationdate >= "2020") and (bib.doctype any "a") sortBy Dat/sort.descending',
  },
  {
    id: "jeunesse",
    label: "Jeunesse hors BD",
    query:
      '(bib.set any "youth") and (bib.language any "fre") and (bib.publicationdate >= "2020") and (bib.doctype any "a") not (bib.subject adj "bande dessinee") sortBy Dat/sort.descending',
  },
  {
    id: "documentaires",
    label: "Documentaires et essais",
    query:
      '(bib.subject all "documentaire") and (bib.language any "fre") and (bib.publicationdate >= "2020") and (bib.doctype any "a") sortBy Dat/sort.descending',
  },
];

const sleep = (milliseconds) =>
  new Promise((resolvePromise) => setTimeout(resolvePromise, milliseconds));

function decodeXml(value = "") {
  return value
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .trim();
}

function xmlValues(record, field) {
  return [...record.matchAll(new RegExp(`<dc:${field}>([\\s\\S]*?)<\\/dc:${field}>`, "g"))]
    .map((match) => decodeXml(match[1].replace(/<[^>]+>/g, " ")))
    .filter(Boolean);
}

function normalizeIsbn(value = "") {
  return value.replace(/[^0-9X]/gi, "").toUpperCase();
}

function isbn13FromIdentifiers(identifiers) {
  const values = identifiers
    .flatMap((identifier) => identifier.match(/(?:ISBN\s*)?([0-9X -]{10,20})/gi) || [])
    .map(normalizeIsbn);
  return values.find((value) => value.length === 13) || null;
}

function normalizeText(value = "") {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("fr")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function titleSimilarity(left, right) {
  const referenceTitle = left.split(/\s+\/\s+/)[0];
  const leftTokens = new Set(normalizeText(referenceTitle).split(" ").filter(Boolean));
  const rightTokens = new Set(normalizeText(right).split(" ").filter(Boolean));
  if (!leftTokens.size || !rightTokens.size) return 0;
  let intersection = 0;
  leftTokens.forEach((token) => {
    if (rightTokens.has(token)) intersection += 1;
  });
  return (2 * intersection) / (leftTokens.size + rightTokens.size);
}

async function fetchWithRetry(url, options = {}, attempts = 3) {
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 45_000);
    try {
      const response = await fetch(url, {
        ...options,
        headers: { "User-Agent": USER_AGENT, ...(options.headers || {}) },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if ((response.status === 429 || response.status >= 500) && attempt < attempts) {
        await response.body?.cancel();
        await sleep(700 * 2 ** (attempt - 1));
        continue;
      }
      return response;
    } catch (error) {
      clearTimeout(timeout);
      lastError = error;
      if (attempt < attempts) await sleep(700 * 2 ** (attempt - 1));
    }
  }
  throw lastError || new Error(`Échec réseau pour ${url}`);
}

async function loadBnfCategory(category) {
  const url = new URL(BNF_SRU_ENDPOINT);
  url.searchParams.set("version", "1.2");
  url.searchParams.set("operation", "searchRetrieve");
  url.searchParams.set("recordSchema", "dublincore");
  url.searchParams.set("maximumRecords", "80");
  url.searchParams.set("query", category.query);

  const response = await fetchWithRetry(url);
  if (!response.ok) throw new Error(`BnF SRU ${category.id}: HTTP ${response.status}`);
  const xml = await response.text();
  const records = [...xml.matchAll(/<srw:recordData>([\s\S]*?)<\/srw:recordData>/g)];
  const seen = new Set();
  const books = [];

  for (const match of records) {
    const record = match[1];
    const identifiers = xmlValues(record, "identifier");
    const isbn = isbn13FromIdentifiers(identifiers);
    const title = xmlValues(record, "title")[0];
    if (!isbn || !title || seen.has(isbn)) continue;
    seen.add(isbn);
    books.push({
      category: category.id,
      categoryLabel: category.label,
      isbn,
      expected: {
        title,
        authors: xmlValues(record, "creator"),
        publisher: xmlValues(record, "publisher")[0] || null,
        publishedDate: xmlValues(record, "date")[0] || null,
        subjects: xmlValues(record, "subject"),
        ark: identifiers.find((identifier) => identifier.includes("ark:/")) || null,
      },
    });
    if (books.length === TARGET_PER_CATEGORY) break;
  }

  if (books.length < TARGET_PER_CATEGORY) {
    throw new Error(
      `${category.label}: seulement ${books.length}/${TARGET_PER_CATEGORY} notices avec ISBN-13`,
    );
  }
  return books;
}

function selectGoogleEdition(items, isbn) {
  return (
    items.find((item) =>
      item.volumeInfo?.industryIdentifiers?.some(
        (identifier) => normalizeIsbn(identifier.identifier) === isbn,
      ),
    ) || items[0]
  );
}

async function benchmarkGoogle(book) {
  const url = new URL(GOOGLE_BOOKS_ENDPOINT);
  url.searchParams.set("q", `isbn:${book.isbn}`);
  url.searchParams.set("maxResults", "10");
  const apiKey = (
    process.env.GOOGLE_BOOKS_API_KEY || process.env.VITE_GOOGLE_BOOKS_API_KEY
  )?.trim();
  if (apiKey) {
    url.searchParams.set("key", apiKey);
  }
  const startedAt = performance.now();
  try {
    const response = await fetchWithRetry(url);
    const latencyMs = Math.round(performance.now() - startedAt);
    if (!response.ok) return { found: false, cover: false, latencyMs, status: response.status };
    const data = await response.json();
    const item = selectGoogleEdition(data.items || [], book.isbn);
    const info = item?.volumeInfo;
    const exactIsbn = Boolean(
      info?.industryIdentifiers?.some(
        (identifier) => normalizeIsbn(identifier.identifier) === book.isbn,
      ),
    );
    return {
      found: Boolean(info),
      exactIsbn,
      title: info?.title || null,
      titleSimilarity: info?.title ? titleSimilarity(book.expected.title, info.title) : 0,
      authors: info?.authors || [],
      publisher: info?.publisher || null,
      publishedDate: info?.publishedDate || null,
      description: info?.description || null,
      pageCount: info?.pageCount || null,
      categories: info?.categories || [],
      cover: Boolean(info?.imageLinks?.thumbnail),
      latencyMs,
      status: response.status,
    };
  } catch (error) {
    return { found: false, cover: false, latencyMs: Math.round(performance.now() - startedAt), error: String(error) };
  }
}

async function benchmarkOpenLibrary(book) {
  const url = new URL(OPEN_LIBRARY_ENDPOINT);
  url.searchParams.set("bibkeys", `ISBN:${book.isbn}`);
  url.searchParams.set("format", "json");
  url.searchParams.set("jscmd", "data");
  const startedAt = performance.now();
  try {
    const response = await fetchWithRetry(url);
    const latencyMs = Math.round(performance.now() - startedAt);
    if (!response.ok) return { found: false, cover: false, latencyMs, status: response.status };
    const data = await response.json();
    const info = data[`ISBN:${book.isbn}`];
    const coverUrl = `https://covers.openlibrary.org/b/isbn/${book.isbn}-M.jpg?default=false`;
    await sleep(400);
    const coverResponse = await fetchWithRetry(coverUrl, {}, 2);
    const coverContentType = coverResponse.headers.get("content-type") || "";
    const cover = coverResponse.ok && coverContentType.toLowerCase().startsWith("image/");
    await coverResponse.body?.cancel();
    return {
      found: Boolean(info),
      exactIsbn: Boolean(info),
      title: info?.title || null,
      titleSimilarity: info?.title ? titleSimilarity(book.expected.title, info.title) : 0,
      authors: info?.authors?.map((author) => author.name).filter(Boolean) || [],
      publisher: info?.publishers?.[0]?.name || null,
      publishedDate: info?.publish_date || null,
      description: info?.notes || info?.subtitle || null,
      pageCount: info?.number_of_pages || null,
      categories: info?.subjects?.map((subject) => subject.name || subject).filter(Boolean) || [],
      cover,
      latencyMs,
      status: response.status,
    };
  } catch (error) {
    return { found: false, cover: false, latencyMs: Math.round(performance.now() - startedAt), error: String(error) };
  }
}

async function benchmarkBnfCover(book) {
  const url = new URL(BNF_COVER_ENDPOINT);
  url.searchParams.set("EAN", book.isbn);
  url.searchParams.set("couverture", "1");
  const startedAt = performance.now();
  try {
    const response = await fetchWithRetry(url, {}, 2);
    const latencyMs = Math.round(performance.now() - startedAt);
    const contentType = response.headers.get("content-type") || "";
    const cover = response.ok && contentType.toLowerCase().startsWith("image/");
    await response.body?.cancel();
    return { found: true, exactIsbn: true, cover, latencyMs, status: response.status };
  } catch (error) {
    return { found: true, exactIsbn: true, cover: false, latencyMs: Math.round(performance.now() - startedAt), error: String(error) };
  }
}

async function mapConcurrent(values, concurrency, mapper, progressLabel) {
  const results = new Array(values.length);
  let nextIndex = 0;
  let completed = 0;
  async function worker() {
    while (nextIndex < values.length) {
      const currentIndex = nextIndex;
      nextIndex += 1;
      results[currentIndex] = await mapper(values[currentIndex], currentIndex);
      completed += 1;
      if (completed % 10 === 0 || completed === values.length) {
        console.log(`${progressLabel}: ${completed}/${values.length}`);
      }
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(concurrency, values.length) }, () => worker()),
  );
  return results;
}

function percentage(value, total) {
  return total ? Math.round((value / total) * 1000) / 10 : 0;
}

function percentile(values, ratio) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!sorted.length) return 0;
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * ratio))];
}

function summarize(rows, source) {
  const values = rows.map((row) => row[source]);
  return {
    unavailable: values.length > 0 && values.every((value) => value.status === 429),
    found: values.filter((value) => value.found).length,
    exactIsbn: values.filter((value) => value.exactIsbn).length,
    reliableTitle: values.filter((value) => value.titleSimilarity >= 0.65).length,
    cover: values.filter((value) => value.cover).length,
    p50LatencyMs: percentile(values.map((value) => value.latencyMs), 0.5),
    p95LatencyMs: percentile(values.map((value) => value.latencyMs), 0.95),
  };
}

function markdownReport(payload) {
  const { rows, summary, generatedAt } = payload;
  const lines = [
    "# Benchmark des sources bibliographiques de Kodeks",
    "",
    `Date : ${generatedAt}`,
    "",
    "Corpus public : 100 éditions françaises récentes issues du catalogue BnF, réparties en cinq catégories de 20. Ce choix mesure bien les lacunes des sources actuelles sur les éditions françaises, mais favorise mécaniquement la présence des métadonnées BnF. Les couvertures BnF, elles, sont testées séparément et ne sont pas garanties par la présence d'une notice.",
    "",
    "## Résultats globaux",
    "",
    "| Source | Notice trouvée | ISBN exact | Titre cohérent | Couverture | Latence p50 | Latence p95 |",
    "|---|---:|---:|---:|---:|---:|---:|",
  ];
  for (const [source, label] of [["google", "Google Books"], ["openLibrary", "Open Library"], ["bnf", "BnF"]]) {
    const value = summary[source];
    if (value.unavailable) {
      lines.push(`| ${label} | Indisponible (HTTP 429) | — | — | — | ${value.p50LatencyMs} ms | ${value.p95LatencyMs} ms |`);
      continue;
    }
    lines.push(
      `| ${label} | ${value.found}/100 (${percentage(value.found, 100)} %) | ${value.exactIsbn}/100 | ${source === "bnf" ? "100/100 (corpus)" : `${value.reliableTitle}/100`} | ${value.cover}/100 (${percentage(value.cover, 100)} %) | ${value.p50LatencyMs} ms | ${value.p95LatencyMs} ms |`,
    );
  }
  lines.push("", "## Résultats par catégorie", "");
  lines.push("| Catégorie | Google notice / couverture | Open Library notice / couverture | BnF couverture | Couverture combinée |", "|---|---:|---:|---:|---:|");
  for (const category of categories) {
    const subset = rows.filter((row) => row.category === category.id);
    const google = summarize(subset, "google");
    const openLibrary = summarize(subset, "openLibrary");
    const bnf = summarize(subset, "bnf");
    const combinedCover = subset.filter((row) => row.google.cover || row.openLibrary.cover || row.bnf.cover).length;
    lines.push(`| ${category.label} | ${google.found}/20 / ${google.cover}/20 | ${openLibrary.found}/20 / ${openLibrary.cover}/20 | ${bnf.cover}/20 | ${combinedCover}/20 |`);
  }
  lines.push(
    "",
    "## Lecture",
    "",
    `- Le comportement ISBN actuel (Google, puis Open Library seulement si Google ne trouve aucune notice) trouve ${summary.currentPipeline.found}/100 notices et ${summary.currentPipeline.cover}/100 couvertures dans ce corpus.`,
    ...(summary.google.unavailable
      ? ["- Google Books n'a pas pu être évalué : les 100 requêtes ont reçu HTTP 429, avec un quota quotidien nul dans l'environnement testé. Aucune clé `VITE_GOOGLE_BOOKS_API_KEY` n'est actuellement configurée dans `.env`."]
      : []),
    `- L'agrégation des trois sources porte la disponibilité d'une couverture à ${summary.combined.cover}/100.`,
    `- ${summary.googleWithoutCoverButAlternative}/100 éditions ont une notice Google sans couverture alors qu'une autre source fournit une couverture : le fallback uniquement en cas d'absence de notice perd donc des images utiles.`,
    `- ${summary.disagreementCount}/100 résultats Google ou Open Library ont un titre insuffisamment proche de la notice de référence et doivent rester soumis au classement ou à la vérification humaine.`,
    "",
    "Les résultats détaillés et les erreurs réseau figurent dans le fichier JSON associé.",
    "",
  );
  return lines.join("\n");
}

async function main() {
  console.log("Constitution du corpus BnF...");
  const categoryResults = await Promise.all(categories.map(loadBnfCategory));
  const corpus = categoryResults.flat();
  console.log(`Corpus constitué : ${corpus.length} éditions.`);

  const googleResults = await mapConcurrent(corpus, 5, benchmarkGoogle, "Google Books");
  const openLibraryResults = await mapConcurrent(
    corpus,
    1,
    async (book) => {
      const result = await benchmarkOpenLibrary(book);
      await sleep(1050);
      return result;
    },
    "Open Library",
  );
  const bnfResults = await mapConcurrent(corpus, 2, benchmarkBnfCover, "Couvertures BnF");

  const rows = corpus.map((book, index) => ({
    ...book,
    google: googleResults[index],
    openLibrary: openLibraryResults[index],
    bnf: bnfResults[index],
  }));
  const google = summarize(rows, "google");
  const openLibrary = summarize(rows, "openLibrary");
  const bnf = summarize(rows, "bnf");
  const currentPipelineRows = rows.map((row) => ({
    current: row.google.found ? row.google : row.openLibrary,
  }));
  const currentPipeline = summarize(currentPipelineRows, "current");
  const combinedCover = rows.filter(
    (row) => row.google.cover || row.openLibrary.cover || row.bnf.cover,
  ).length;
  const payload = {
    generatedAt: new Date().toISOString(),
    methodology: {
      corpusSize: corpus.length,
      targetPerCategory: TARGET_PER_CATEGORY,
      categories,
      caveat: "Corpus issu de la BnF : adéquat pour les éditions françaises, mais favorable à la couverture métadonnées BnF.",
    },
    summary: {
      google,
      openLibrary,
      bnf,
      currentPipeline,
      combined: { cover: combinedCover },
      googleWithoutCoverButAlternative: rows.filter(
        (row) => row.google.found && !row.google.cover && (row.openLibrary.cover || row.bnf.cover),
      ).length,
      disagreementCount: rows.filter(
        (row) =>
          (row.google.found && row.google.titleSimilarity < 0.65) ||
          (row.openLibrary.found && row.openLibrary.titleSimilarity < 0.65),
      ).length,
    },
    rows,
  };

  await mkdir(OUTPUT_DIR, { recursive: true });
  const stamp = new Date().toISOString().slice(0, 10);
  const jsonPath = resolve(OUTPUT_DIR, `${stamp}-book-sources.json`);
  const markdownPath = resolve(OUTPUT_DIR, `${stamp}-book-sources.md`);
  await writeFile(jsonPath, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
  await writeFile(markdownPath, markdownReport(payload), "utf8");
  console.log(`Rapport JSON : ${jsonPath}`);
  console.log(`Rapport Markdown : ${markdownPath}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
