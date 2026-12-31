import { compareRanked } from "./compareRanked";

/** Ranked elements in read order, then unranked ones in their list order. */
export function sortByRank<T extends { id: string }>(
  list: readonly T[],
  rankOf: (id: string) => string | undefined
): T[] {
  const ranked: { item: T; id: string; rank: string }[] = [];
  const unranked: T[] = [];
  for (const item of list) {
    const rank = rankOf(item.id);
    if (rank === undefined) {
      unranked.push(item);
    } else {
      ranked.push({ item, id: item.id, rank });
    }
  }
  ranked.sort(compareRanked);
  return [...ranked.map((entry) => entry.item), ...unranked];
}
