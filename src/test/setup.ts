import '@testing-library/jest-dom/vitest';

// Node ≥ 25 expose un `localStorage` global (inutilisable sans
// `--localstorage-file`) qui masque celui de jsdom. On fournit un stockage
// mémoire conforme pour que les tests passent sur toutes les versions de Node.
class MemoryStorage implements Storage {
  private values = new Map<string, string>();
  get length() {
    return this.values.size;
  }
  clear() {
    this.values.clear();
  }
  getItem(key: string) {
    return this.values.has(key) ? (this.values.get(key) as string) : null;
  }
  key(index: number) {
    return [...this.values.keys()][index] ?? null;
  }
  removeItem(key: string) {
    this.values.delete(key);
  }
  setItem(key: string, value: string) {
    this.values.set(key, String(value));
  }
}

if (typeof window !== 'undefined') {
  for (const name of ['localStorage', 'sessionStorage'] as const) {
    let usable = false;
    try {
      usable = typeof window[name]?.clear === 'function';
    } catch {
      usable = false;
    }
    if (!usable) {
      Object.defineProperty(window, name, {
        configurable: true,
        value: new MemoryStorage(),
      });
    }
  }
}
