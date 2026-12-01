import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/server/firebaseIdToken.js", async (importOriginal) => {
  const original = await importOriginal<typeof import("./firebaseIdToken")>();
  return { ...original, verifyFirebaseIdToken: vi.fn(async () => ({ admin: true })) };
});

import shelfScanHandler from "../../api/admin/shelf-scan";
import { estimateCostUsd, shelfResponseSchema } from "./shelfScanPrompt";

const IMAGE = "data:image/jpeg;base64,AAAA";

function createResponse() {
  const state: { statusCode: number; body: unknown } = { statusCode: 0, body: undefined };
  const response = {
    setHeader: vi.fn(),
    status(code: number) {
      state.statusCode = code;
      return response;
    },
    json(body: unknown) {
      state.body = body;
    },
  };
  return { response, state };
}

function openAIReply(books: unknown[]) {
  return new Response(
    JSON.stringify({
      model: "modele-test",
      output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify({ books, warnings: [] }) }] }],
      usage: { input_tokens: 1000, output_tokens: 200, total_tokens: 1200 },
    }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
}

describe("shelf scan API", () => {
  beforeEach(() => {
    process.env.FIREBASE_PROJECT_ID ??= "kodeks-test";
    process.env.OPENAI_API_KEY = "cle-de-test";
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.OPENAI_PRICE_INPUT_PER_MTOK;
    delete process.env.OPENAI_PRICE_OUTPUT_PER_MTOK;
  });

  it("refuse une requête sans authentification", async () => {
    const { response, state } = createResponse();
    await shelfScanHandler({ method: "POST", headers: {}, body: {} }, response);
    expect(state.statusCode).toBe(401);
    expect(state.body).toEqual({ code: "AUTH_REQUIRED", error: "Authentification requise." });
  });

  it("demande la zone de chaque dos sur la photo entière et renvoie le coût si les tarifs sont connus", async () => {
    process.env.OPENAI_PRICE_INPUT_PER_MTOK = "2";
    process.env.OPENAI_PRICE_OUTPUT_PER_MTOK = "10";
    const fetchMock = vi.fn(async () => openAIReply([]));
    vi.stubGlobal("fetch", fetchMock);
    const { response, state } = createResponse();

    await shelfScanHandler(
      { method: "POST", headers: { authorization: "Bearer jeton" }, body: { imageDataUrl: IMAGE } },
      response,
    );

    expect(state.statusCode).toBe(200);
    const sent = JSON.parse(((fetchMock.mock.calls[0] as unknown[])[1] as RequestInit).body as string);
    expect(sent.text.format.schema.properties.books.items.required).toContain("spineBox");
    expect(sent.input[0].content).toHaveLength(2);
    expect((state.body as { usage: { estimatedCostUsd: number } }).usage.estimatedCostUsd).toBeCloseTo(0.004);
  });

  it("envoie les gros plans en un seul appel, chacun précédé de son numéro de dos", async () => {
    const fetchMock = vi.fn(async () => openAIReply([]));
    vi.stubGlobal("fetch", fetchMock);
    const { response, state } = createResponse();

    await shelfScanHandler(
      {
        method: "POST",
        headers: { authorization: "Bearer jeton" },
        body: { closeups: [{ position: 3, imageDataUrl: IMAGE }, { position: 7, imageDataUrl: IMAGE }] },
      },
      response,
    );

    expect(state.statusCode).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const sent = JSON.parse(((fetchMock.mock.calls[0] as unknown[])[1] as RequestInit).body as string);
    const texts = sent.input[0].content.filter((item: { type: string }) => item.type === "input_text");
    expect(texts.map((item: { text: string }) => item.text)).toContain("Dos n° 7");
    expect(sent.text.format.schema.properties.books.items.required).not.toContain("spineBox");
    // Sans tarifs renseignés, aucun coût n'est inventé.
    expect((state.body as { usage: { estimatedCostUsd?: number } }).usage.estimatedCostUsd).toBeUndefined();
  });

  it("refuse une liste de gros plans vide ou invalide", async () => {
    vi.stubGlobal("fetch", vi.fn());
    for (const closeups of [[], [{ position: "a", imageDataUrl: IMAGE }], [{ position: 1, imageDataUrl: "pas une image" }]]) {
      const { response, state } = createResponse();
      await shelfScanHandler(
        { method: "POST", headers: { authorization: "Bearer jeton" }, body: { closeups } },
        response,
      );
      expect(state.statusCode).toBe(400);
    }
  });
});

describe("shelf scan prompt", () => {
  it("garde un schéma strict : tous les champs sont requis", () => {
    const item = shelfResponseSchema("photo").properties.books.items;
    expect(Object.keys(item.properties).sort()).toEqual([...item.required].sort());
  });

  it("n'estime un coût qu'avec des tarifs valides", () => {
    expect(estimateCostUsd(1_000_000, 0, { OPENAI_PRICE_INPUT_PER_MTOK: "1.5", OPENAI_PRICE_OUTPUT_PER_MTOK: "6" })).toBe(1.5);
    expect(estimateCostUsd(1000, 1000, {})).toBeUndefined();
    expect(estimateCostUsd(1000, 1000, { OPENAI_PRICE_INPUT_PER_MTOK: "abc", OPENAI_PRICE_OUTPUT_PER_MTOK: "1" })).toBeUndefined();
  });
});
