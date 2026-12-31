import type { CollectionItem } from "@/collections/types";
import type { ReduceSelector } from "./types";

/** Items arrive newest-first, so ordinal 0 is the newest. */
export function applyReduceSelector(
  items: readonly CollectionItem[],
  selector: ReduceSelector
): readonly CollectionItem[] {
  if (items.length === 0) {
    return [];
  }
  if (selector.kind === "all") {
    return items;
  }
  if (selector.kind === "newestN") {
    return items.slice(0, Math.max(0, selector.n));
  }
  const ordinal =
    selector.kind === "newest"
      ? 0
      : selector.kind === "oldest"
        ? -1
        : selector.n;
  // For the "at" selector, negative indices should yield nothing
  if (selector.kind === "at" && ordinal < 0) {
    return [];
  }
  const item = items.at(ordinal);
  return item === undefined ? [] : [item];
}
