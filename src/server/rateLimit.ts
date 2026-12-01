/**
 * Limiteur d'usage en mémoire, par instance de fonction Vercel.
 *
 * Gratuit et sans base de données : il ne remplace pas un pare-feu, mais
 * suffit à empêcher qu'un visiteur ou un script épuise les quotas des
 * catalogues (Google Books, Open Library, BnF) depuis une même instance.
 */

export interface RateLimitRule {
  /** Nombre maximal de requêtes dans la fenêtre. */
  limit: number;
  /** Durée de la fenêtre glissante, en millisecondes. */
  windowMs: number;
}

export interface RateLimitResult {
  allowed: boolean;
  /** Secondes à attendre avant qu'une requête soit de nouveau acceptée. */
  retryAfterSeconds: number;
}

const MAX_TRACKED_KEYS = 5_000;

export class SlidingWindowRateLimiter {
  private readonly hits = new Map<string, number[]>();

  check(key: string, rule: RateLimitRule, nowMs = Date.now()): RateLimitResult {
    const windowStart = nowMs - rule.windowMs;
    const recent = (this.hits.get(key) ?? []).filter((time) => time > windowStart);

    if (recent.length >= rule.limit) {
      this.hits.set(key, recent);
      const retryAfterMs = recent[0] + rule.windowMs - nowMs;
      return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil(retryAfterMs / 1000)) };
    }

    recent.push(nowMs);
    this.hits.delete(key);
    this.hits.set(key, recent);
    this.evictOldest();
    return { allowed: true, retryAfterSeconds: 0 };
  }

  reset(): void {
    this.hits.clear();
  }

  private evictOldest(): void {
    while (this.hits.size > MAX_TRACKED_KEYS) {
      const oldestKey = this.hits.keys().next().value;
      if (oldestKey === undefined) return;
      this.hits.delete(oldestKey);
    }
  }
}

/** Petit cache mémoire à durée de vie fixe, borné en nombre d'entrées. */
export class TtlCache<T> {
  private readonly entries = new Map<string, { value: T; expiresAt: number }>();
  private readonly ttlMs: number;
  private readonly maxEntries: number;

  constructor(ttlMs: number, maxEntries: number) {
    this.ttlMs = ttlMs;
    this.maxEntries = maxEntries;
  }

  get(key: string, nowMs = Date.now()): T | undefined {
    const entry = this.entries.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= nowMs) {
      this.entries.delete(key);
      return undefined;
    }
    return entry.value;
  }

  set(key: string, value: T, nowMs = Date.now()): void {
    this.entries.delete(key);
    this.entries.set(key, { value, expiresAt: nowMs + this.ttlMs });
    while (this.entries.size > this.maxEntries) {
      const oldestKey = this.entries.keys().next().value;
      if (oldestKey === undefined) return;
      this.entries.delete(oldestKey);
    }
  }

  clear(): void {
    this.entries.clear();
  }
}

/**
 * Adresse IP du client. Sur Vercel, `x-real-ip` et `x-forwarded-for` sont
 * renseignés par la plateforme et ne peuvent pas être imposés par le client.
 */
export function getClientIp(
  headers: Record<string, string | string[] | undefined>,
): string {
  const pick = (name: string): string | undefined => {
    const value = headers[name];
    return Array.isArray(value) ? value[0] : value;
  };
  const realIp = pick("x-real-ip")?.trim();
  if (realIp) return realIp;
  const forwarded = pick("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || "inconnue";
}
