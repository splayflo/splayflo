import { isRecord } from "./isRecord";

/**
 * Every published page id a stored value holds: each string under a `pageId`
 * key, at any depth (a published node's `data.page.pageId`). The server's
 * cleanup runs it over live documents and kept versions, as it does
 * `collectMediaReferences`, so a page nobody holds can be taken down.
 */
export function collectPageIds(value: unknown): Set<string> {
  const found = new Set<string>();
  // A stack, not recursion: a canvas can nest deeper than a call stack likes.
  const pending: unknown[] = [value];
  while (pending.length > 0) {
    const current = pending.pop();
    if (Array.isArray(current)) {
      pending.push(...current);
      continue;
    }
    if (!isRecord(current)) {
      continue;
    }
    for (const [key, child] of Object.entries(current)) {
      if (key === "pageId" && typeof child === "string") {
        found.add(child);
      } else {
        pending.push(child);
      }
    }
  }
  return found;
}
