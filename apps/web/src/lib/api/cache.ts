import { PublicApiError } from "./public-api.ts";

export type CacheOptions = {
  /** How long an answer is used without asking again. */
  freshMs?: number;
  /** How old an answer may be to stand in while the API is unreachable. */
  staleMs?: number;
  /** Answers kept at most; the oldest go first. Unknown paths are answers too. */
  maxEntries?: number;
  /** Tests move the clock. */
  now?: () => number;
  /** Told when an old answer stands in for the API. */
  onStale?: (key: string, error: PublicApiError) => void;
};

/** `generation` is the cache's at the time the answer was asked for. */
type Entry = { value: unknown; storedAt: number; generation: number };

const MINUTE = 60 * 1000;

/** The API is down or overloaded, as opposed to refusing the request. */
function isOutage(error: unknown): error is PublicApiError {
  if (!(error instanceof PublicApiError)) return false;
  return error.status === undefined || error.status >= 500 || error.status === 429;
}

/**
 * The API's answers in this server's memory: 60 seconds fresh, then asked again. If the API is
 * unreachable, an answer up to 24 hours old stands in, so a restart of the API does not take the
 * website down. `purge` makes every answer old at once, but keeps it as the stand-in. Drafts never
 * come here: they belong to one browser and change with every save.
 */
export function createApiCache({
  freshMs = MINUTE,
  staleMs = 24 * 60 * MINUTE,
  maxEntries = 1000,
  now = Date.now,
  onStale = () => {},
}: CacheOptions = {}) {
  const entries = new Map<string, Entry>();
  const loading = new Map<string, Promise<unknown>>();
  /** Grows with every purge: answers asked for before it are old. */
  let generation = 0;

  function store(key: string, entry: Entry) {
    entries.delete(key);
    entries.set(key, entry);
    while (entries.size > maxEntries) entries.delete(entries.keys().next().value!);
  }

  async function load<T>(key: string, fetch: () => Promise<T>): Promise<T> {
    const entry = { storedAt: now(), generation };
    try {
      const value = await fetch();
      // Purged meanwhile: still the best stand-in, but asked again next time. An answer asked for
      // after this one may have come first; it is newer, so it stays.
      const current = entries.get(key);
      if (!current || current.generation <= entry.generation) store(key, { ...entry, value });
      return value;
    } catch (error) {
      const old = entries.get(key);
      if (old && isOutage(error) && now() - old.storedAt <= staleMs) {
        onStale(key, error);
        return old.value as T;
      }
      throw error;
    }
  }

  return {
    /** The answer for `key`: from memory while fresh, else from `fetch`, once for all who ask. */
    async get<T>(key: string, fetch: () => Promise<T>): Promise<T> {
      const entry = entries.get(key);
      if (entry?.generation === generation && now() - entry.storedAt < freshMs) {
        return entry.value as T;
      }
      const pending = loading.get(key);
      if (pending) return pending as Promise<T>;
      const promise: Promise<T> = load(key, fetch).finally(() => {
        if (loading.get(key) === promise) loading.delete(key);
      });
      loading.set(key, promise);
      return promise;
    },

    /** Content changed: every answer is asked for again, and stays as a stand-in until then. */
    purge(): void {
      generation += 1;
      // Who asks from now on waits for an answer given after the change.
      loading.clear();
    },
  };
}

export type ApiCache = ReturnType<typeof createApiCache>;
