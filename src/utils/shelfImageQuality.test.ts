import { describe, expect, it } from "vitest";
import { measureImageQuality, qualityWarning, spineCropRect } from "./shelfImageQuality";

function image(width: number, height: number, pixel: (x: number, y: number) => number): number[] {
  return Array.from({ length: width * height }, (_, index) => pixel(index % width, Math.floor(index / width)));
}

describe("qualité de la photo d'étagère", () => {
  it("repère une photo uniforme comme floue et une photo sombre comme sombre", () => {
    const flat = measureImageQuality(image(40, 40, () => 140), 40, 40);
    expect(flat.blurry).toBe(true);
    expect(flat.tooDark).toBe(false);

    const dark = measureImageQuality(image(40, 40, (x) => (x % 2 ? 10 : 40)), 40, 40);
    expect(dark.tooDark).toBe(true);
  });

  it("considère nette une photo pleine de détails contrastés (comme des lettres)", () => {
    const sharp = measureImageQuality(image(40, 40, (x, y) => ((x + y) % 3 === 0 ? 240 : 60)), 40, 40);
    expect(sharp.blurry).toBe(false);
    expect(qualityWarning(sharp)).toBeNull();
  });

  it("formule un conseil lisible", () => {
    expect(qualityWarning({ brightness: 30, sharpness: 10, tooDark: true, blurry: true })).toContain("sombre et floue");
    expect(qualityWarning(undefined)).toBeNull();
  });
});

describe("recadrage d'un dos", () => {
  it("ajoute une marge et reste dans la photo", () => {
    const rect = spineCropRect({ xStart: 10, xEnd: 14, yStart: 5, yEnd: 95, orientation: "vertical" }, 1000, 800);
    expect(rect).not.toBeNull();
    expect(rect!.x).toBeLessThan(100);
    expect(rect!.x + rect!.width).toBeGreaterThan(140);
    expect(rect!.y).toBe(16);
    expect(rect!.y + rect!.height).toBeLessThanOrEqual(800);
  });

  it("accepte des bornes inversées ou hors limites et refuse une zone vide", () => {
    const rect = spineCropRect({ xStart: 98, xEnd: 105, yStart: 100, yEnd: -5, orientation: "vertical" }, 500, 500);
    expect(rect).toMatchObject({ y: 0 });
    expect(rect!.x + rect!.width).toBeLessThanOrEqual(500);
    expect(spineCropRect({ xStart: 20, xEnd: 20, yStart: 0, yEnd: 100, orientation: "vertical" }, 500, 500)).toBeNull();
  });
});
