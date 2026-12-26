/**
 * Turns a request for many into one per id: what is asked for in the same moment goes out
 * together, at most `limit` per request and each id once. An id the answer lacks is `null`.
 */
export function batched<T extends { id: string }>(
  load: (ids: string[]) => Promise<T[]>,
  limit: number,
): (id: string) => Promise<T | null> {
  let waiting: { ids: string[]; found: Promise<Map<string, T>> } | null = null;

  async function send(ids: string[]) {
    const parts: Promise<T[]>[] = [];
    for (let start = 0; start < ids.length; start += limit) {
      parts.push(load(ids.slice(start, start + limit)));
    }
    return new Map((await Promise.all(parts)).flat().map((each) => [each.id, each]));
  }

  return async (id) => {
    if (!waiting) {
      const ids: string[] = [];
      const found = new Promise<void>((resolve) => setTimeout(resolve)).then(() => {
        waiting = null;
        return send(ids);
      });
      waiting = { ids, found };
    }
    if (!waiting.ids.includes(id)) waiting.ids.push(id);
    return (await waiting.found).get(id) ?? null;
  };
}
