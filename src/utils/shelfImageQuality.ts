import type { ShelfSpineBox } from "../types/shelfImport";

/**
 * Calculs purs (sans DOM) pour la photo d'étagère : contrôle de netteté et de
 * luminosité avant envoi, et zone de recadrage d'un dos pour la deuxième passe.
 */

export interface ShelfImageQuality {
  /** Luminosité moyenne, de 0 (noir) à 255 (blanc). */
  brightness: number;
  /** Variance du laplacien : plus elle est basse, plus la photo est floue. */
  sharpness: number;
  tooDark: boolean;
  blurry: boolean;
}

/** Seuils mesurés sur une version réduite à 480 px de large. */
export const DARK_THRESHOLD = 60;
export const BLUR_THRESHOLD = 90;

/** `gray` : un niveau de gris (0-255) par pixel, ligne par ligne. */
export function measureImageQuality(
  gray: ArrayLike<number>,
  width: number,
  height: number,
): ShelfImageQuality {
  let total = 0;
  for (let index = 0; index < width * height; index += 1) total += gray[index];
  const brightness = width * height > 0 ? total / (width * height) : 0;

  let sum = 0;
  let sumOfSquares = 0;
  let count = 0;
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const index = y * width + x;
      const laplacian =
        gray[index - width] + gray[index + width] + gray[index - 1] + gray[index + 1] - 4 * gray[index];
      sum += laplacian;
      sumOfSquares += laplacian * laplacian;
      count += 1;
    }
  }
  const mean = count ? sum / count : 0;
  const sharpness = count ? sumOfSquares / count - mean * mean : 0;

  return {
    brightness: Math.round(brightness),
    sharpness: Math.round(sharpness),
    tooDark: brightness < DARK_THRESHOLD,
    blurry: count > 0 && sharpness < BLUR_THRESHOLD,
  };
}

export function qualityWarning(quality: ShelfImageQuality | undefined): string | null {
  if (!quality) return null;
  if (quality.tooDark && quality.blurry) return "Photo sombre et floue : reprenez-la avec plus de lumière.";
  if (quality.tooDark) return "Photo sombre : ajoutez de la lumière ou rapprochez-vous d'une fenêtre.";
  if (quality.blurry) return "Photo floue : tenez le téléphone immobile et laissez-le faire la mise au point.";
  return null;
}

export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

const clampPercent = (value: number) => Math.min(100, Math.max(0, Number.isFinite(value) ? value : 0));

/**
 * Zone à recadrer pour un dos, en pixels, avec une marge : les boîtes
 * renvoyées par le modèle sont approximatives. `null` si la zone est vide.
 */
export function spineCropRect(box: ShelfSpineBox, imageWidth: number, imageHeight: number): CropRect | null {
  const xStart = clampPercent(Math.min(box.xStart, box.xEnd));
  const xEnd = clampPercent(Math.max(box.xStart, box.xEnd));
  const yStart = clampPercent(Math.min(box.yStart, box.yEnd));
  const yEnd = clampPercent(Math.max(box.yStart, box.yEnd));
  if (xEnd - xStart < 0.5 || yEnd - yStart < 0.5) return null;

  // Marge : 35 % de la largeur du dos de chaque côté (au moins 1 % de la photo),
  // 3 % de la hauteur de la photo en haut et en bas.
  const horizontalMargin = Math.max(1, (xEnd - xStart) * 0.35);
  const verticalMargin = 3;
  const left = clampPercent(xStart - horizontalMargin);
  const right = clampPercent(xEnd + horizontalMargin);
  const top = clampPercent(yStart - verticalMargin);
  const bottom = clampPercent(yEnd + verticalMargin);

  const x = Math.floor((left / 100) * imageWidth);
  const y = Math.floor((top / 100) * imageHeight);
  return {
    x,
    y,
    width: Math.max(1, Math.ceil((right / 100) * imageWidth) - x),
    height: Math.max(1, Math.ceil((bottom / 100) * imageHeight) - y),
  };
}
