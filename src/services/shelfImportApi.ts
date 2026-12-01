import type { User } from "firebase/auth";
import type { ShelfAnalysisResponse } from "../types/shelfImport";

interface ShelfImportApiErrorBody {
  error?: string;
  code?: string;
}

export class ShelfImportApiError extends Error {
  readonly code?: string;
  readonly status?: number;

  constructor(
    message: string,
    code?: string,
    status?: number,
  ) {
    super(message);
    this.name = "ShelfImportApiError";
    this.code = code;
    this.status = status;
  }
}

async function postShelfScan(body: unknown, user: User): Promise<ShelfAnalysisResponse> {
  const idToken = await user.getIdToken();
  const response = await fetch("/api/admin/shelf-scan", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${idToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    let errorBody: ShelfImportApiErrorBody = {};
    try {
      errorBody = (await response.json()) as ShelfImportApiErrorBody;
    } catch {
      // La réponse peut provenir de la plateforme avant d'atteindre la fonction.
    }
    throw new ShelfImportApiError(
      errorBody.error || "L'analyse de la photo n'a pas abouti.",
      errorBody.code,
      response.status,
    );
  }

  return (await response.json()) as ShelfAnalysisResponse;
}

/** Première passe : la photo entière d'une tablette. */
export function analyzeShelfPhoto(imageDataUrl: string, user: User): Promise<ShelfAnalysisResponse> {
  return postShelfScan({ imageDataUrl }, user);
}

/** Deuxième passe : les gros plans des dos incertains d'une photo, en un seul appel. */
export function analyzeShelfCloseups(
  closeups: Array<{ position: number; imageDataUrl: string }>,
  user: User,
): Promise<ShelfAnalysisResponse> {
  return postShelfScan({ closeups }, user);
}
