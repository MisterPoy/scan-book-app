import { describe, expect, it } from "vitest";
import { SlidingWindowRateLimiter, TtlCache, getClientIp } from "./rateLimit";

describe("SlidingWindowRateLimiter", () => {
  it("accepte jusqu'à la limite puis indique le délai d'attente", () => {
    const limiter = new SlidingWindowRateLimiter();
    const rule = { limit: 2, windowMs: 60_000 };

    expect(limiter.check("a", rule, 0).allowed).toBe(true);
    expect(limiter.check("a", rule, 10_000).allowed).toBe(true);
    const refused = limiter.check("a", rule, 20_000);
    expect(refused.allowed).toBe(false);
    expect(refused.retryAfterSeconds).toBe(40);
  });

  it("libère la place quand la fenêtre glisse", () => {
    const limiter = new SlidingWindowRateLimiter();
    const rule = { limit: 1, windowMs: 1_000 };

    expect(limiter.check("a", rule, 0).allowed).toBe(true);
    expect(limiter.check("a", rule, 500).allowed).toBe(false);
    expect(limiter.check("a", rule, 1_001).allowed).toBe(true);
  });
});

describe("TtlCache", () => {
  it("oublie les entrées expirées et les plus anciennes", () => {
    const cache = new TtlCache<number>(1_000, 2);
    cache.set("a", 1, 0);
    cache.set("b", 2, 0);
    cache.set("c", 3, 0);

    expect(cache.get("a", 10)).toBeUndefined();
    expect(cache.get("b", 10)).toBe(2);
    expect(cache.get("c", 1_001)).toBeUndefined();
  });
});

describe("getClientIp", () => {
  it("privilégie l'adresse fournie par Vercel", () => {
    expect(getClientIp({ "x-real-ip": "203.0.113.1", "x-forwarded-for": "1.1.1.1" })).toBe("203.0.113.1");
    expect(getClientIp({ "x-forwarded-for": "198.51.100.2, 10.0.0.1" })).toBe("198.51.100.2");
    expect(getClientIp({})).toBe("inconnue");
  });
});
