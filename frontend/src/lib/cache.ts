/**
 * Secure, bounded in-memory LRU cache for SmartDoc frontend.
 *
 * Security guarantees:
 * - Lives strictly in RAM (never writes messages, emails, tokens, or images to disk/localStorage/IndexedDB).
 * - Every key is scoped by userId (use `cacheKey(userId, scope, id)`).
 * - Entire cache is wiped automatically on `smartdoc-session-ended`, logout, and account deletion.
 * - Image object URLs are automatically revoked on eviction or cache clear to prevent memory leaks.
 */

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

export class MemoryLRUCache<T> {
  private readonly store = new Map<string, CacheEntry<T>>();

  constructor(
    private readonly maxEntries: number,
    private readonly defaultTtlMs: number,
    private readonly onEvict?: (value: T, key: string) => void,
  ) {}

  get(key: string): T | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (Date.now() > entry.expiresAt) {
      this.delete(key);
      return undefined;
    }
    // Refresh LRU order.
    this.store.delete(key);
    this.store.set(key, entry);
    return entry.value;
  }

  set(key: string, value: T, ttlMs = this.defaultTtlMs): void {
    const existing = this.store.get(key);
    if (existing) {
      this.store.delete(key);
      if (existing.value !== value) {
        this.onEvict?.(existing.value, key);
      }
    }
    this.store.set(key, {
      value,
      expiresAt: Date.now() + Math.max(0, ttlMs),
    });
    while (this.store.size > this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey === undefined) break;
      this.delete(oldestKey);
    }
  }

  delete(key: string): void {
    const entry = this.store.get(key);
    if (!entry) return;
    this.store.delete(key);
    this.onEvict?.(entry.value, key);
  }

  deleteByPrefix(prefix: string): void {
    for (const key of Array.from(this.store.keys())) {
      if (key.startsWith(prefix)) {
        this.delete(key);
      }
    }
  }

  clear(): void {
    if (this.onEvict) {
      for (const [key, entry] of this.store.entries()) {
        this.onEvict(entry.value, key);
      }
    }
    this.store.clear();
  }
}

export const CACHE_TTL = {
  WORKSPACES_MS: 2 * 60 * 1000,
  SESSIONS_MS: 2 * 60 * 1000,
  MESSAGES_MS: 2 * 60 * 1000,
  SOURCES_MS: 60 * 1000,
  IMAGES_MS: 5 * 60 * 1000,
} as const;

export function cacheKey(userId: string | undefined, scope: string, id = ""): string {
  return `${userId || "anon"}:${scope}:${id}`;
}

/** General bounded metadata cache (workspaces, session lists, sources overviews). */
export const dataCache = new MemoryLRUCache<unknown>(120, CACHE_TTL.SESSIONS_MS);

/** Bounded conversation message cache (max 20 recently opened conversations). */
export const messageCache = new MemoryLRUCache<unknown>(20, CACHE_TTL.MESSAGES_MS);

/** Bounded authenticated image object-URL cache (revokes blob URLs on eviction). */
export const imageCache = new MemoryLRUCache<string>(
  40,
  CACHE_TTL.IMAGES_MS,
  (objectUrl) => {
    if (typeof URL !== "undefined" && objectUrl.startsWith("blob:")) {
      URL.revokeObjectURL(objectUrl);
    }
  },
);

export function clearAllCache(): void {
  dataCache.clear();
  messageCache.clear();
  imageCache.clear();
}

// Wipe all in-memory user data whenever the session ends (401/403).
if (typeof window !== "undefined") {
  window.addEventListener("smartdoc-session-ended", clearAllCache);
}
