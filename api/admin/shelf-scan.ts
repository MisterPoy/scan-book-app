import {
  FirebaseIdTokenError,
  FirebaseIdTokenServiceError,
  verifyFirebaseIdToken,
} from "../../src/server/firebaseIdToken.js";
import {
  MAX_CLOSEUPS_PER_REQUEST,
  estimateCostUsd,
  shelfInstructions,
  shelfResponseSchema,
  shelfUserText,
} from "../../src/server/shelfScanPrompt.js";

interface ApiRequest {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface ApiResponse {
  setHeader(name: string, value: string): void;
  status(code: number): ApiResponse;
  json(body: unknown): void;
}

interface ShelfScanBody {
  imageDataUrl?: unknown;
  closeups?: unknown;
}

interface ShelfCloseup {
  position: number;
  imageDataUrl: string;
}

interface OpenAIResponseBody {
  model?: string;
  output?: Array<{
    type?: string;
    content?: Array<{ type?: string; text?: string }>;
  }>;
  usage?: {
    input_tokens?: number;
    output_tokens?: number;
    total_tokens?: number;
    input_tokens_details?: { cached_tokens?: number };
    output_tokens_details?: { reasoning_tokens?: number };
  };
  error?: { message?: string; code?: string | null; type?: string | null };
}

interface OpenAIFailure {
  status: number;
  code: "OPENAI_ACCOUNT_ERROR" | "OPENAI_REQUEST_FAILED";
  message: string;
}

/**
 * Traduit un refus d'OpenAI en message utile pour l'administrateur.
 * Le message brut d'OpenAI n'est jamais renvoyé : il peut citer une partie de la clé.
 */
export function describeOpenAIFailure(
  status: number,
  error: OpenAIResponseBody["error"],
): OpenAIFailure {
  const code = error?.code || "";
  const text = (error?.message || "").toLowerCase();

  if (status === 401) {
    if (text.includes("insufficient permissions") || text.includes("missing scopes")) {
      return {
        status: 502,
        code: "OPENAI_ACCOUNT_ERROR",
        message: "La clé OpenAI du serveur n'a pas la permission d'utiliser l'API Responses.",
      };
    }
    if (code === "expired_api_key" || text.includes("expired")) {
      return {
        status: 502,
        code: "OPENAI_ACCOUNT_ERROR",
        message: "La clé OpenAI du serveur a expiré. Créez-en une nouvelle et remplacez-la sur Vercel.",
      };
    }
    if (code === "invalid_api_key" || text.includes("incorrect api key")) {
      return {
        status: 502,
        code: "OPENAI_ACCOUNT_ERROR",
        message: "La clé OpenAI du serveur est invalide ou révoquée.",
      };
    }
    return {
      status: 502,
      code: "OPENAI_ACCOUNT_ERROR",
      message: "La configuration OpenAI du serveur a été refusée.",
    };
  }
  if (status === 429) {
    return code === "insufficient_quota"
      ? {
          status: 429,
          code: "OPENAI_ACCOUNT_ERROR",
          message: "Le crédit OpenAI du compte est épuisé ou la facturation n'est pas active.",
        }
      : {
          status: 429,
          code: "OPENAI_ACCOUNT_ERROR",
          message: "Le quota OpenAI est momentanément atteint. Réessayez dans quelques instants.",
        };
  }
  if (status === 403) {
    return {
      status: 502,
      code: "OPENAI_ACCOUNT_ERROR",
      message: "OpenAI refuse l'accès depuis ce compte ou cette région.",
    };
  }
  if (status === 404 || code === "model_not_found") {
    return {
      status: 502,
      code: "OPENAI_ACCOUNT_ERROR",
      message: "Le modèle de vision configuré n'est pas disponible pour ce compte OpenAI.",
    };
  }
  return {
    status: 502,
    code: "OPENAI_REQUEST_FAILED",
    message: "Le service d'analyse n'a pas pu traiter la photo.",
  };
}

const MAX_IMAGE_DATA_URL_LENGTH = 4_100_000;
const SUPPORTED_DATA_URL = /^data:image\/(jpeg|png|webp);base64,[a-zA-Z0-9+/=\r\n]+$/;

type ParsedShelfRequest =
  | { mode: "photo"; imageDataUrl: string }
  | { mode: "closeups"; closeups: ShelfCloseup[] }
  | { error: { status: number; code: string; message: string } };

/** Valide la photo entière, ou la liste des gros plans de la deuxième passe. */
function parseShelfRequest(body: ShelfScanBody): ParsedShelfRequest {
  const invalid = { error: { status: 400, code: "INVALID_IMAGE", message: "La photo transmise n'est pas valide." } };
  const tooLarge = { error: { status: 413, code: "IMAGE_TOO_LARGE", message: "La photo est trop volumineuse." } };

  if (Array.isArray(body.closeups)) {
    if (body.closeups.length === 0 || body.closeups.length > MAX_CLOSEUPS_PER_REQUEST) return invalid;
    const closeups: ShelfCloseup[] = [];
    for (const item of body.closeups) {
      const candidate = item as Partial<ShelfCloseup> | null;
      if (
        !candidate ||
        !Number.isInteger(candidate.position) ||
        typeof candidate.imageDataUrl !== "string" ||
        !SUPPORTED_DATA_URL.test(candidate.imageDataUrl)
      ) {
        return invalid;
      }
      closeups.push({ position: candidate.position as number, imageDataUrl: candidate.imageDataUrl });
    }
    const totalLength = closeups.reduce((sum, closeup) => sum + closeup.imageDataUrl.length, 0);
    return totalLength > MAX_IMAGE_DATA_URL_LENGTH ? tooLarge : { mode: "closeups", closeups };
  }

  if (typeof body.imageDataUrl !== "string" || !SUPPORTED_DATA_URL.test(body.imageDataUrl)) return invalid;
  if (body.imageDataUrl.length > MAX_IMAGE_DATA_URL_LENGTH) return tooLarge;
  return { mode: "photo", imageDataUrl: body.imageDataUrl };
}

function buildUserContent(request: Exclude<ParsedShelfRequest, { error: unknown }>) {
  if (request.mode === "photo") {
    return [
      { type: "input_text", text: shelfUserText("photo") },
      { type: "input_image", image_url: request.imageDataUrl, detail: "original" },
    ];
  }
  return [
    { type: "input_text", text: shelfUserText("closeups") },
    ...request.closeups.flatMap((closeup) => [
      { type: "input_text", text: `Dos n° ${closeup.position}` },
      { type: "input_image", image_url: closeup.imageDataUrl, detail: "high" },
    ]),
  ];
}


function getHeader(request: ApiRequest, name: string): string | undefined {
  const value = request.headers[name] ?? request.headers[name.toLowerCase()];
  return Array.isArray(value) ? value[0] : value;
}

function getProjectId(): string | undefined {
  // The ID token is issued for the same Firebase project as the web app.
  // Prefer that existing value so a stale server-only setting cannot reject
  // every otherwise valid session.
  return process.env.VITE_FIREBASE_PROJECT_ID || process.env.FIREBASE_PROJECT_ID;
}

function parseRequestBody(body: unknown): ShelfScanBody {
  if (typeof body === "string") {
    try {
      return JSON.parse(body) as ShelfScanBody;
    } catch {
      return {};
    }
  }
  return body && typeof body === "object" ? (body as ShelfScanBody) : {};
}

function extractOutputText(response: OpenAIResponseBody): string | null {
  for (const item of response.output || []) {
    if (item.type !== "message") continue;
    for (const content of item.content || []) {
      if (content.type === "output_text" && content.text) return content.text;
    }
  }
  return null;
}

function sendError(
  response: ApiResponse,
  status: number,
  code: string,
  error: string,
): void {
  response.status(status).json({ code, error });
}

export default async function handler(request: ApiRequest, response: ApiResponse) {
  response.setHeader("Cache-Control", "no-store");

  if (request.method !== "POST") {
    response.setHeader("Allow", "POST");
    sendError(response, 405, "METHOD_NOT_ALLOWED", "Méthode non autorisée.");
    return;
  }

  const authorization = getHeader(request, "authorization");
  if (!authorization?.startsWith("Bearer ")) {
    sendError(response, 401, "AUTH_REQUIRED", "Authentification requise.");
    return;
  }

  const projectId = getProjectId();
  if (!projectId) {
    sendError(response, 503, "SERVER_NOT_CONFIGURED", "La vérification Firebase n'est pas configurée.");
    return;
  }

  try {
    const decodedToken = await verifyFirebaseIdToken(authorization.slice(7), projectId);
    if (decodedToken.admin !== true) {
      sendError(response, 403, "ADMIN_REQUIRED", "Cette fonction est réservée à l'administrateur.");
      return;
    }
  } catch (error) {
    if (error instanceof FirebaseIdTokenServiceError) {
      sendError(response, 503, "AUTH_SERVICE_UNAVAILABLE", "La vérification de session est momentanément indisponible.");
      return;
    }
    if (error instanceof FirebaseIdTokenError) {
      sendError(response, 401, "INVALID_TOKEN", "Votre session doit être renouvelée.");
      return;
    }
    sendError(response, 503, "AUTH_SERVICE_UNAVAILABLE", "La vérification de session est momentanément indisponible.");
    return;
  }

  const body = parseRequestBody(request.body);
  const shelfRequest = parseShelfRequest(body);
  if ("error" in shelfRequest) {
    sendError(response, shelfRequest.error.status, shelfRequest.error.code, shelfRequest.error.message);
    return;
  }

  // Une clé collée avec un espace ou un retour à la ligne serait refusée par OpenAI.
  const openAIKey = process.env.OPENAI_API_KEY?.trim();
  if (!openAIKey) {
    sendError(
      response,
      503,
      "OPENAI_NOT_CONFIGURED",
      "L'analyse d'étagère n'est pas encore configurée sur le serveur.",
    );
    return;
  }

  const model = process.env.OPENAI_VISION_MODEL || "gpt-6-luna";
  let openAIResponse: Response;
  const startedAt = Date.now();
  try {
    openAIResponse = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${openAIKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        store: false,
        reasoning: { effort: "low" },
        max_output_tokens: shelfRequest.mode === "photo" ? 8000 : 4000,
        instructions: shelfInstructions(shelfRequest.mode),
        input: [{ role: "user", content: buildUserContent(shelfRequest) }],
        text: {
          verbosity: "low",
          format: {
            type: "json_schema",
            name: "shelf_book_detection",
            strict: true,
            schema: shelfResponseSchema(shelfRequest.mode),
          },
        },
      }),
    });
  } catch {
    sendError(
      response,
      502,
      "OPENAI_UNREACHABLE",
      "Le service d'analyse est momentanément injoignable.",
    );
    return;
  }

  let openAIBody: OpenAIResponseBody;
  try {
    openAIBody = (await openAIResponse.json()) as OpenAIResponseBody;
  } catch {
    sendError(response, 502, "OPENAI_INVALID_RESPONSE", "Le service d'analyse a renvoyé une réponse illisible.");
    return;
  }

  if (!openAIResponse.ok) {
    // Journal Vercel : statut, code et type seulement, jamais le message (il peut citer la clé).
    console.error("[shelf-scan] OpenAI a refusé la requête", {
      status: openAIResponse.status,
      code: openAIBody.error?.code ?? null,
      type: openAIBody.error?.type ?? null,
      model,
    });
    const failure = describeOpenAIFailure(openAIResponse.status, openAIBody.error);
    sendError(response, failure.status, failure.code, failure.message);
    return;
  }

  const outputText = extractOutputText(openAIBody);
  if (!outputText) {
    sendError(response, 502, "OPENAI_EMPTY_RESPONSE", "Aucun résultat exploitable n'a été reçu.");
    return;
  }

  try {
    const parsed = JSON.parse(outputText) as { books: unknown[]; warnings: string[] };
    const durationMs = Date.now() - startedAt;
    response.status(200).json({
      ...parsed,
      model: openAIBody.model || model,
      usage: openAIBody.usage
        ? {
            inputTokens: openAIBody.usage.input_tokens || 0,
            outputTokens: openAIBody.usage.output_tokens || 0,
            totalTokens: openAIBody.usage.total_tokens || 0,
            cachedTokens: openAIBody.usage.input_tokens_details?.cached_tokens || 0,
            reasoningTokens: openAIBody.usage.output_tokens_details?.reasoning_tokens || 0,
            durationMs,
            estimatedCostUsd: estimateCostUsd(
              openAIBody.usage.input_tokens || 0,
              openAIBody.usage.output_tokens || 0,
            ),
          }
        : undefined,
    });
  } catch {
    sendError(response, 502, "OPENAI_INVALID_JSON", "Le résultat de l'analyse n'a pas pu être interprété.");
  }
}
