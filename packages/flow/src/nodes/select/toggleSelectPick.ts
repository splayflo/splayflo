import type { SelectPick } from "./types";

/** Insert in prompt order, preserving the relative order of existing picks. */
export function toggleSelectPick(
  previous: readonly SelectPick[],
  pick: SelectPick,
  displayedKeys: readonly string[]
): SelectPick[] {
  const present = previous.some((item) => item.socketKey === pick.socketKey);
  if (present) {
    return previous.filter((item) => item.socketKey !== pick.socketKey);
  }
  const later = new Set(
    displayedKeys.slice(displayedKeys.indexOf(pick.socketKey) + 1)
  );
  const next = previous.findIndex((item) => later.has(item.socketKey));
  const at = next === -1 ? previous.length : next;
  return [...previous.slice(0, at), pick, ...previous.slice(at)];
}
