/**
 * Schéma et consignes envoyés à OpenAI pour l'analyse des photos d'étagère
 * (fonction réservée à l'administrateur, `api/admin/shelf-scan.ts`).
 *
 * Deux passes :
 * - « photo » : la photo entière d'une tablette, un élément par dos visible,
 *   avec une boîte approximative pour pouvoir recadrer ensuite ;
 * - « closeups » : les gros plans des dos restés incertains, recadrés et
 *   redressés dans le navigateur, envoyés ensemble en un seul appel.
 */

export const MAX_CLOSEUPS_PER_REQUEST = 16;

const nullableString = { anyOf: [{ type: "string" }, { type: "null" }] } as const;

const spineBoxSchema = {
  type: "object",
  additionalProperties: false,
  required: ["xStart", "xEnd", "yStart", "yEnd", "orientation"],
  properties: {
    xStart: { type: "number" },
    xEnd: { type: "number" },
    yStart: { type: "number" },
    yEnd: { type: "number" },
    orientation: { type: "string", enum: ["vertical", "horizontal"] },
  },
} as const;

function bookItemSchema(withSpineBox: boolean) {
  const required = [
    "position",
    "visibleText",
    "title",
    "author",
    "volume",
    "series",
    "collection",
    "publisher",
    "isbnVisible",
    "confidence",
    "status",
    "note",
    ...(withSpineBox ? ["spineBox"] : []),
  ];
  return {
    type: "object",
    additionalProperties: false,
    required,
    properties: {
      position: { type: "integer" },
      visibleText: { type: "string" },
      title: nullableString,
      author: nullableString,
      volume: nullableString,
      series: nullableString,
      collection: nullableString,
      publisher: nullableString,
      isbnVisible: nullableString,
      confidence: { type: "string", enum: ["high", "medium", "low"] },
      status: { type: "string", enum: ["readable", "uncertain", "unreadable"] },
      note: { type: "string" },
      ...(withSpineBox ? { spineBox: { anyOf: [spineBoxSchema, { type: "null" }] } } : {}),
    },
  };
}

export function shelfResponseSchema(mode: "photo" | "closeups") {
  return {
    type: "object",
    additionalProperties: false,
    required: ["books", "warnings"],
    properties: {
      books: { type: "array", items: bookItemSchema(mode === "photo") },
      warnings: { type: "array", items: { type: "string" } },
    },
  };
}

const COMMON_RULES =
  "N'invente jamais un titre, un auteur, un éditeur, une série ou un ISBN. " +
  "Sur un dos de manga ou de BD, le numéro de tome est souvent un chiffre isolé, en gros, en bas ou en haut du dos : " +
  "mets-le dans volume (chiffre seul) et le nom de la série dans series ; title reçoit le titre propre du tome s'il est écrit, " +
  "sinon le nom de la série. collection reçoit la collection éditoriale (par exemple Folio, Le Livre de Poche, Shonen) " +
  "seulement si elle est écrite. isbnVisible reçoit un ISBN seulement s'il est lisible en entier, sinon null. " +
  "visibleText recopie le texte brut lu sur le dos, ligne par ligne séparées par « / ». " +
  "Si le texte ne permet pas d'identifier le livre, utilise null pour les champs inconnus et classe l'élément " +
  "uncertain ou unreadable. Ne déduis pas une édition précise.";

export function shelfInstructions(mode: "photo" | "closeups"): string {
  if (mode === "closeups") {
    return (
      "Tu relis avec prudence des gros plans de dos de livres, recadrés et redressés à partir d'une photo d'étagère. " +
      "Chaque image est précédée de son numéro de dos : reprends ce numéro dans position et retourne exactement un élément par image. " +
      "Le texte peut rester tourné d'un quart de tour : lis-le dans le sens où il est lisible. " +
      COMMON_RULES
    );
  }
  return (
    "Tu extrais avec prudence les livres visibles sur une photo d'étagère. " +
    "Retourne un élément par dos de livre visible, dans l'ordre de lecture de gauche à droite puis de haut en bas, " +
    "position commençant à 1. spineBox donne la zone approximative du dos en pourcentage de la largeur (xStart, xEnd) " +
    "et de la hauteur (yStart, yEnd) de la photo, de 0 à 100, avec orientation vertical si le texte du dos court de haut en bas " +
    "ou de bas en haut, horizontal si le livre est couché ; null si la zone est impossible à situer. " +
    COMMON_RULES
  );
}

export function shelfUserText(mode: "photo" | "closeups"): string {
  return mode === "closeups"
    ? "Relis ces dos de livres un par un. Sois conservateur et signale toute incertitude."
    : "Identifie les livres visibles sur cette photo. Sois conservateur et signale toute incertitude.";
}

/**
 * Coût estimé en dollars, à partir des jetons renvoyés par OpenAI et des tarifs
 * renseignés dans Vercel (`OPENAI_PRICE_INPUT_PER_MTOK`, `OPENAI_PRICE_OUTPUT_PER_MTOK`,
 * en dollars par million de jetons). `undefined` si les tarifs ne sont pas renseignés :
 * aucun prix n'est inventé.
 */
export function estimateCostUsd(
  inputTokens: number,
  outputTokens: number,
  env: Record<string, string | undefined> = process.env,
): number | undefined {
  const inputPrice = Number.parseFloat(env.OPENAI_PRICE_INPUT_PER_MTOK || "");
  const outputPrice = Number.parseFloat(env.OPENAI_PRICE_OUTPUT_PER_MTOK || "");
  if (!Number.isFinite(inputPrice) || !Number.isFinite(outputPrice) || inputPrice < 0 || outputPrice < 0) {
    return undefined;
  }
  return (inputTokens * inputPrice + outputTokens * outputPrice) / 1_000_000;
}
