import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./catalogProviders", () => ({
  queryCatalogProviders: vi.fn(async () => ({
    books: [],
    providers: [{ source: "BnF", status: "ok" }],
  })),
}));

vi.mock("./firebaseIdToken", async (importOriginal) => {
  const original = await importOriginal<typeof import("./firebaseIdToken")>();
  return {
    ...original,
    verifyFirebaseIdToken: vi.fn(async (token: string) => {
      if (token === "jeton-admin") return { sub: "admin-uid", admin: true };
      if (token === "jeton-lecteur") return { sub: "lecteur-uid" };
      throw new original.FirebaseIdTokenError();
    }),
  };
});

import catalogSearchHandler, {
  ANONYMOUS_RULE,
  catalogRateLimiter,
  catalogResultCache,
} from "../../api/catalog/search";
import { queryCatalogProviders } from "./catalogProviders";

function createResponse() {
  const result = {
    statusCode: 0,
    body: undefined as unknown,
    headers: {} as Record<string, string>,
  };
  const response = {
    setHeader(name: string, value: string) {
      result.headers[name] = value;
    },
    status(code: number) {
      result.statusCode = code;
      return response;
    },
    json(body: unknown) {
      result.body = body;
    },
  };
  return { response, result };
}

function anonymousRequest(body: unknown, ip = "203.0.113.7") {
  return { method: "POST", headers: { "x-real-ip": ip }, body };
}

describe("catalog search API", () => {
  beforeEach(() => {
    process.env.FIREBASE_PROJECT_ID ??= "kodeks-test";
    catalogRateLimiter.reset();
    catalogResultCache.clear();
    vi.mocked(queryCatalogProviders).mockClear();
  });

  it("accepte une recherche texte sans connexion", async () => {
    const { response, result } = createResponse();
    await catalogSearchHandler(anonymousRequest({ mode: "text", query: "Dune" }), response);

    expect(result.statusCode).toBe(200);
    expect(queryCatalogProviders).toHaveBeenCalledTimes(1);
  });

  it("réserve l'identification d'étagère aux comptes connectés", async () => {
    const { response, result } = createResponse();
    await catalogSearchHandler(
      anonymousRequest({ mode: "shelf", title: "One Piece" }),
      response,
    );

    expect(result.statusCode).toBe(401);
    expect(result.body).toMatchObject({ code: "AUTH_REQUIRED" });
  });

  it("réserve l'identification d'étagère à l'administrateur", async () => {
    const shelfRequest = (token: string) => ({
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "x-real-ip": "203.0.113.7" },
      body: { mode: "shelf", title: "One Piece" },
    });

    const reader = createResponse();
    await catalogSearchHandler(shelfRequest("jeton-lecteur"), reader.response);
    expect(reader.result.statusCode).toBe(403);
    expect(reader.result.body).toMatchObject({ code: "ADMIN_REQUIRED" });

    const admin = createResponse();
    await catalogSearchHandler(shelfRequest("jeton-admin"), admin.response);
    expect(admin.result.statusCode).toBe(200);
  });

  it("refuse un jeton mal formé au lieu de l'ignorer", async () => {
    const { response, result } = createResponse();
    await catalogSearchHandler(
      { method: "POST", headers: { authorization: "Bearer abc" }, body: { mode: "text", query: "Dune" } },
      response,
    );

    expect(result.statusCode).toBe(401);
    expect(result.body).toMatchObject({ code: "INVALID_TOKEN" });
  });

  it("limite les visiteurs par adresse IP avec un délai d'attente", async () => {
    for (let index = 0; index < ANONYMOUS_RULE.limit; index += 1) {
      const { response, result } = createResponse();
      await catalogSearchHandler(anonymousRequest({ mode: "text", query: `Livre ${index}` }), response);
      expect(result.statusCode).toBe(200);
    }

    const { response, result } = createResponse();
    await catalogSearchHandler(anonymousRequest({ mode: "text", query: "Un de trop" }), response);
    expect(result.statusCode).toBe(429);
    expect(result.body).toMatchObject({ code: "RATE_LIMITED" });
    expect(Number(result.headers["Retry-After"])).toBeGreaterThan(0);

    const other = createResponse();
    await catalogSearchHandler(
      anonymousRequest({ mode: "text", query: "Autre visiteur" }, "198.51.100.4"),
      other.response,
    );
    expect(other.result.statusCode).toBe(200);
  });

  it("sert une recherche identique depuis le cache", async () => {
    for (let index = 0; index < 2; index += 1) {
      const { response, result } = createResponse();
      await catalogSearchHandler(anonymousRequest({ mode: "isbn", isbn: "9782070360024" }), response);
      expect(result.statusCode).toBe(200);
    }
    expect(queryCatalogProviders).toHaveBeenCalledTimes(1);
  });

  it("renvoie une erreur propre si le moteur échoue", async () => {
    vi.mocked(queryCatalogProviders).mockRejectedValueOnce(new Error("panne"));
    const { response, result } = createResponse();
    await catalogSearchHandler(anonymousRequest({ mode: "text", query: "Panne" }), response);

    expect(result.statusCode).toBe(502);
    expect(result.body).toMatchObject({ code: "CATALOG_UNAVAILABLE" });
  });
});
