import { describe, expect, it } from "vitest";
import {
  computeShelfOutcome,
  emptyTokens,
  shelfLogsToCsv,
  summarizeShelfLogs,
  tokensCostUsd,
  tokensFromUsage,
  type ShelfScanLog,
} from "./shelfScanLog";

const prices = { input: 0.1, cachedInput: 0.01, output: 0.5 };

function sampleLog(): ShelfScanLog {
  const firstPass = tokensFromUsage({
    inputTokens: 10_000,
    outputTokens: 2_000,
    totalTokens: 12_000,
    cachedTokens: 1_000,
    reasoningTokens: 500,
    durationMs: 9_000,
  });
  return {
    createdAtIso: "2026-12-02T10:00:00.000Z",
    model: "gpt-6-luna",
    photos: [
      {
        index: 0,
        name: "Étagère; salon",
        origin: "kodeks-photo",
        width: 3000,
        height: 2250,
        encodedBytes: 2_048_000,
        sharpness: 152.4,
        firstPass,
        detected: 12,
        uncertain: 2,
        unreadable: 1,
        outcome: { keptAsProposed: 8, corrected: 2, rejected: 1, unresolved: 1, duplicates: 0 },
      },
    ],
    totals: firstPass,
    totalDurationMs: 20_000,
    outcome: { keptAsProposed: 8, corrected: 2, rejected: 1, unresolved: 1, duplicates: 0, added: 10, atIso: "x" },
  };
}

describe("journal des analyses d'étagère", () => {
  it("compte les jetons en cache au tarif du cache", () => {
    const tokens = { ...emptyTokens(), inputTokens: 1_000_000, cachedTokens: 400_000, outputTokens: 100_000 };
    // 600 000 × 0,10 + 400 000 × 0,01 + 100 000 × 0,50, par million
    expect(tokensCostUsd(tokens, prices)).toBeCloseTo(0.06 + 0.004 + 0.05, 6);
  });

  it("résume coût par photo et précision", () => {
    const summary = summarizeShelfLogs([sampleLog()], prices);
    expect(summary.photos).toBe(1);
    expect(summary.calls).toBe(1);
    expect(summary.tokensPerPhoto).toBe(12_000);
    expect(summary.secondsPerPhoto).toBe(20);
    expect(summary.accuracy).toBeCloseTo(8 / 12);
    expect(summary.costPerPhotoUsd).toBeCloseTo((9_000 * 0.1 + 1_000 * 0.01 + 2_000 * 0.5) / 1_000_000);
  });

  it("exporte une ligne par photo, lisible par un tableur français", () => {
    const csv = shelfLogsToCsv([sampleLog()], prices);
    const lines = csv.replace("\uFEFF", "").split("\r\n");
    expect(lines).toHaveLength(2);
    expect(lines[0].split(";")).toContain("cout_usd");
    expect(lines[1]).toContain("152,4");
    expect(lines[1]).toContain("Caméra Kodeks (pleine résolution)");
  });

  it("distingue livres gardés, corrigés, écartés et non trouvés", () => {
    const rows = [
      { id: "a", status: "ready" as const, selected: true, selectedIsbn: "1", detection: { photoIndex: 0 } },
      { id: "b", status: "review" as const, selected: true, selectedIsbn: "9", detection: { photoIndex: 0 } },
      { id: "c", status: "review" as const, selected: false, selectedIsbn: "3", detection: { photoIndex: 1 } },
      { id: "d", status: "unresolved" as const, selected: false, selectedIsbn: null, detection: { photoIndex: 1 } },
      { id: "e", status: "duplicate" as const, selected: false, selectedIsbn: "5", detection: { photoIndex: 1 } },
      { id: "f", status: "review" as const, selected: true, selectedIsbn: "6", detection: { photoIndex: 1 } },
    ];
    const initial = new Map<string, string | null>([["a", "1"], ["b", "2"], ["c", "3"], ["d", null], ["e", "5"], ["f", "6"]]);
    const { total, perPhoto } = computeShelfOutcome(rows, initial, new Set(["f"]));
    expect(total).toEqual({ keptAsProposed: 1, corrected: 2, rejected: 1, unresolved: 1, duplicates: 1 });
    expect(perPhoto.get(0)).toEqual({ keptAsProposed: 1, corrected: 1, rejected: 0, unresolved: 0, duplicates: 0 });
  });
});
