import type { NumberedVersion } from "./types";

/** Made order: the earlier made first, then by id (the numbering rule's order for the versions it renumbers). */
export function byMade(
  a: Pick<NumberedVersion, "id" | "madeAt">,
  b: Pick<NumberedVersion, "id" | "madeAt">
): number {
  return a.madeAt - b.madeAt || (a.id < b.id ? -1 : Number(a.id > b.id));
}
