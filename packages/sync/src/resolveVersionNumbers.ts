import { byMade } from "./byMade";
import type { NumberedVersion } from "./types";

/**
 * The numbering rule (spec §2), applied by every device and the server
 * alike, so two copies holding the same versions read the same numbers.
 * `next` starts at the larger of the stored counter and one more than the
 * highest number present. Of the versions sharing a number, one keeps it: a
 * confirmed one first, then the earliest made. Every other one takes `next`,
 * `next + 1`, …, in made order. A number is never reused: a deleted top
 * number stays behind the stored counter.
 */
export function resolveVersionNumbers(
  versions: readonly NumberedVersion[],
  storedNext: number
): { numbers: Map<string, number>; next: number } {
  const highest = versions.reduce(
    (most, version) => Math.max(most, version.number),
    0
  );
  let next = Math.max(storedNext, highest + 1);
  const groups = new Map<number, NumberedVersion[]>();
  for (const version of versions) {
    groups.set(version.number, [
      ...(groups.get(version.number) ?? []),
      version,
    ]);
  }
  const numbers = new Map<string, number>();
  const displaced: NumberedVersion[] = [];
  for (const [number, group] of groups) {
    const [keeper, ...others] = [...group].sort(
      (a, b) => Number(b.confirmed) - Number(a.confirmed) || byMade(a, b)
    );
    if (keeper !== undefined) {
      numbers.set(keeper.id, number);
    }
    displaced.push(...others);
  }
  for (const version of [...displaced].sort(byMade)) {
    numbers.set(version.id, next);
    next += 1;
  }
  return { numbers, next };
}
