/** Rank order, ties broken by id: the order every device reads (spec §2). */
export function compareRanked(
  a: { id: string; rank: string },
  b: { id: string; rank: string }
): number {
  if (a.rank !== b.rank) {
    return a.rank < b.rank ? -1 : 1;
  }
  if (a.id === b.id) {
    return 0;
  }
  return a.id < b.id ? -1 : 1;
}
