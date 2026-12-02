import type { ShelfSpineBox } from "../types/shelfImport";
import { measureImageQuality, spineCropRect, type ShelfImageQuality } from "./shelfImageQuality";
import type { ShelfPhotoOrigin } from "./shelfScanLog";

const SUPPORTED_SHELF_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

const MAX_SOURCE_BYTES = 15 * 1024 * 1024;
const MAX_LONG_EDGE = 3000;
// Garde une marge sous la limite de corps de requête de la fonction Vercel.
const MAX_DATA_URL_LENGTH = 4_000_000;

export interface PreparedShelfImage {
  id: string;
  name: string;
  dataUrl: string;
  width: number;
  height: number;
  encodedBytes: number;
  quality?: ShelfImageQuality;
  /**
   * Adresse locale de la photo d'origine, en pleine résolution : les gros plans
   * de la deuxième passe y sont découpés. À libérer avec `releaseShelfImage`.
   */
  sourceUrl?: string;
  sourceWidth?: number;
  sourceHeight?: number;
  /** D'où vient la photo (journal des analyses). */
  origin?: ShelfPhotoOrigin;
}

/** Libère la photo d'origine gardée en mémoire. */
export function releaseShelfImage(photo: Pick<PreparedShelfImage, "sourceUrl">): void {
  if (photo.sourceUrl) URL.revokeObjectURL(photo.sourceUrl);
}

const QUALITY_SAMPLE_WIDTH = 480;
// Gros plans découpés dans l'original : assez grands pour garder les petits textes.
const CLOSEUP_LONG_EDGE = 2000;

/** Mesure la netteté et la luminosité sur une copie réduite de la photo. */
function assessQuality(source: CanvasImageSource, width: number, height: number): ShelfImageQuality | undefined {
  const ratio = Math.min(1, QUALITY_SAMPLE_WIDTH / width);
  const sampleWidth = Math.max(3, Math.round(width * ratio));
  const sampleHeight = Math.max(3, Math.round(height * ratio));
  const canvas = document.createElement("canvas");
  canvas.width = sampleWidth;
  canvas.height = sampleHeight;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return undefined;
  context.drawImage(source, 0, 0, sampleWidth, sampleHeight);
  const { data } = context.getImageData(0, 0, sampleWidth, sampleHeight);
  const gray = new Uint8ClampedArray(sampleWidth * sampleHeight);
  for (let index = 0; index < gray.length; index += 1) {
    const offset = index * 4;
    gray[index] = 0.299 * data[offset] + 0.587 * data[offset + 1] + 0.114 * data[offset + 2];
  }
  return measureImageQuality(gray, sampleWidth, sampleHeight);
}

function loadDataUrl(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Cette image n'a pas pu être relue."));
    image.src = dataUrl;
  });
}

/**
 * Recadre un dos sur la photo préparée et le redresse : un dos vertical est
 * tourné d'un quart de tour pour que son texte soit à l'horizontale.
 * Renvoie `null` si la zone est inutilisable.
 */
export async function cropSpineImage(
  photoUrl: string,
  box: ShelfSpineBox,
): Promise<string | null> {
  const image = await loadDataUrl(photoUrl);
  const rect = spineCropRect(box, image.naturalWidth, image.naturalHeight);
  if (!rect) return null;

  const rotate = box.orientation === "vertical";
  const scale = Math.min(1, CLOSEUP_LONG_EDGE / Math.max(rect.width, rect.height));
  const drawWidth = Math.max(1, Math.round(rect.width * scale));
  const drawHeight = Math.max(1, Math.round(rect.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = rotate ? drawHeight : drawWidth;
  canvas.height = rotate ? drawWidth : drawHeight;
  const context = canvas.getContext("2d");
  if (!context) return null;

  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  if (rotate) {
    // Quart de tour dans le sens inverse des aiguilles d'une montre : le sens
    // le plus courant des dos français (texte de bas en haut).
    context.translate(0, canvas.height);
    context.rotate(-Math.PI / 2);
  }
  context.drawImage(image, rect.x, rect.y, rect.width, rect.height, 0, 0, drawWidth, drawHeight);
  return canvas.toDataURL("image/jpeg", 0.85);
}

/** Petite vignette JPEG (journal des analyses). `null` si elle n'a pas pu être faite. */
export async function makeShelfThumbnail(photoUrl: string, longEdge = 360): Promise<string | null> {
  const image = await loadDataUrl(photoUrl);
  const ratio = Math.min(1, longEdge / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
  const context = canvas.getContext("2d");
  if (!context) return null;
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.6);
}

function loadImage(objectUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Cette image n'a pas pu être lue."));
    image.src = objectUrl;
  });
}

function estimateDataUrlBytes(dataUrl: string): number {
  const base64 = dataUrl.split(",", 2)[1] || "";
  return Math.ceil((base64.length * 3) / 4);
}

export async function prepareShelfImage(file: File): Promise<PreparedShelfImage> {
  if (!SUPPORTED_SHELF_IMAGE_TYPES.has(file.type)) {
    throw new Error("Format non pris en charge. Utilisez une image JPEG, PNG ou WebP.");
  }
  if (file.size > MAX_SOURCE_BYTES) {
    throw new Error("Cette photo dépasse 15 Mo. Recadrez-la ou réduisez sa taille.");
  }

  const sourceUrl = URL.createObjectURL(file);
  try {
    return await prepareFromSource(file, sourceUrl);
  } catch (error) {
    URL.revokeObjectURL(sourceUrl);
    throw error;
  }
}

async function prepareFromSource(file: File, sourceUrl: string): Promise<PreparedShelfImage> {
  const image = await loadImage(sourceUrl);
  const ratio = Math.min(1, MAX_LONG_EDGE / Math.max(image.naturalWidth, image.naturalHeight));
  const width = Math.max(1, Math.round(image.naturalWidth * ratio));
  const height = Math.max(1, Math.round(image.naturalHeight * ratio));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;

  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("La préparation de l'image n'est pas disponible sur ce navigateur.");
  }

  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, height);
  context.drawImage(image, 0, 0, width, height);

  let quality = 0.9;
  let dataUrl = canvas.toDataURL("image/jpeg", quality);
  while (dataUrl.length > MAX_DATA_URL_LENGTH && quality > 0.58) {
    quality -= 0.08;
    dataUrl = canvas.toDataURL("image/jpeg", quality);
  }

  if (dataUrl.length > MAX_DATA_URL_LENGTH) {
    throw new Error("La photo reste trop volumineuse après compression. Recadrez-la davantage.");
  }

  return {
    id: crypto.randomUUID(),
    name: file.name || "Photo d'étagère",
    dataUrl,
    width,
    height,
    encodedBytes: estimateDataUrlBytes(dataUrl),
    quality: assessQuality(canvas, width, height),
    sourceUrl,
    sourceWidth: image.naturalWidth,
    sourceHeight: image.naturalHeight,
  };
}
