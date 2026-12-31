import { generateKeyBetween } from "fractional-indexing";
import { compareRanked } from "./compareRanked";

type Ranked = { id: string; rank: string };

/**
 * The fewest rank writes that make the read order agree with `order` (spec
 * §2, "Order"). With `rerank` the longest run of ranked elements that
 * already agree keeps its ranks; without it every ranked element does, and
 * only unranked ones get a rank. A new rank goes between its neighbours, or
 * right after the previous one where the neighbours are out of order (equal
 * ranks after a merge).
 */
export function planRankWrites(
  order: readonly string[],
  rankOf: (id: string) => string | undefined,
  rerank: boolean
): Map<string, string> {
  const ranked: Ranked[] = [];
  for (const id of order) {
    const rank = rankOf(id);
    if (rank !== undefined) {
      ranked.push({ id, rank });
    }
  }
  const kept = new Set(
    rerank ? longestAgreeingRun(ranked) : ranked.map((entry) => entry.id)
  );
  const writes = new Map<string, string>();
  let previous: string | null = null;
  order.forEach((id, index) => {
    const own = rankOf(id);
    if (own !== undefined && kept.has(id)) {
      previous = own;
      return;
    }
    const next = nextKeptRank(order, index, kept, rankOf);
    const rank =
      previous !== null && next !== null && previous >= next
        ? generateKeyBetween(previous, null)
        : generateKeyBetween(previous, next);
    writes.set(id, rank);
    previous = rank;
  });
  return writes;
}

function nextKeptRank(
  order: readonly string[],
  index: number,
  kept: ReadonlySet<string>,
  rankOf: (id: string) => string | undefined
): string | null {
  for (let ahead = index + 1; ahead < order.length; ahead += 1) {
    const id = order[ahead];
    const rank = id === undefined ? undefined : rankOf(id);
    if (id !== undefined && rank !== undefined && kept.has(id)) {
      return rank;
    }
  }
  return null;
}

/** The ids of the longest run, in list order, whose read order already agrees (an LIS). */
function longestAgreeingRun(ranked: readonly Ranked[]): string[] {
  const tails: number[] = [];
  const parent: number[] = ranked.map(() => -1);
  ranked.forEach((entry, index) => {
    let low = 0;
    let high = tails.length;
    while (low < high) {
      const middle = Math.floor((low + high) / 2);
      const tail = ranked[tails[middle] ?? 0];
      if (tail !== undefined && compareRanked(tail, entry) < 0) {
        low = middle + 1;
      } else {
        high = middle;
      }
    }
    parent[index] = low > 0 ? (tails[low - 1] ?? -1) : -1;
    tails[low] = index;
  });
  const run: string[] = [];
  let at = tails.at(-1) ?? -1;
  while (at !== -1) {
    const entry = ranked[at];
    if (entry !== undefined) {
      run.push(entry.id);
    }
    at = parent[at] ?? -1;
  }
  return run.reverse();
}
