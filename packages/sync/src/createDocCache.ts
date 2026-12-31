import type * as Y from "yjs";

type CachedDoc = { doc: Y.Doc; usedAt: number };

export type DocCache = {
  /** The document, marked used now; undefined when it is not held. */
  get: (key: string) => Y.Doc | undefined;
  /** Holds a document, dropping the least recently used past `maxDocs`. */
  put: (key: string, doc: Y.Doc) => void;
  drop: (key: string) => void;
  /** Drops every document unused for `idleMs`. */
  dropIdle: () => void;
};

/**
 * The server's loaded documents. A `Map` keeps insertion order, and every use
 * moves its entry to the end, so the first entry is always the least
 * recently used. A dropped document loads back equal: everything it holds,
 * pending parts included, is in its rows.
 */
export function createDocCache(options: {
  now: () => number;
  idleMs: number;
  maxDocs: number;
}): DocCache {
  const entries = new Map<string, CachedDoc>();

  const drop = (key: string): void => {
    entries.get(key)?.doc.destroy();
    entries.delete(key);
  };

  return {
    get(key) {
      const entry = entries.get(key);
      if (entry === undefined) {
        return;
      }
      entries.delete(key);
      entries.set(key, { doc: entry.doc, usedAt: options.now() });
      return entry.doc;
    },
    put(key, doc) {
      entries.delete(key);
      entries.set(key, { doc, usedAt: options.now() });
      for (const oldest of entries.keys()) {
        if (entries.size <= options.maxDocs) {
          break;
        }
        drop(oldest);
      }
    },
    drop,
    dropIdle() {
      const cutoff = options.now() - options.idleMs;
      for (const [key, entry] of entries) {
        if (entry.usedAt <= cutoff) {
          drop(key);
        }
      }
    },
  };
}
