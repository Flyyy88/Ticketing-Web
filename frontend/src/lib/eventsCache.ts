interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const TTL_MS = 30_000; // 30 detik
const cacheStore = new Map<string, CacheEntry<unknown>>();

export function getCachedEvents<T>(key: string): T | null {
  const entry = cacheStore.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cacheStore.delete(key);
    return null;
  }
  return entry.data as T;
}

export function setCachedEvents<T>(key: string, data: T): void {
  cacheStore.set(key, {
    data,
    expiresAt: Date.now() + TTL_MS,
  });
}

export function invalidateEventsCache(): void {
  cacheStore.clear();
}
