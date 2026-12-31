import type { MediaMarksPlan } from "./types";

/**
 * Steps 3 and 4 of a pass, decided (storage seam §7). A referenced blob
 * loses its mark. An unreferenced one with no mark, or with a mark in the
 * future (a clock that moved back; it counts as now), is marked now. An
 * unreferenced one whose mark is more than `grace` old (`MEDIA_GRACE_MS`) is
 * due. With a `grace` of 0 every unreferenced blob is due in this pass,
 * marked or not (`collectGarbage({ grace: 0 })`).
 */
export function planMediaMarks(input: {
  blobIds: readonly string[];
  referenced: ReadonlySet<string>;
  marks: ReadonlyMap<string, number>;
  now: number;
  grace: number;
}): MediaMarksPlan {
  const plan: MediaMarksPlan = { mark: [], unmark: [], expired: [] };
  for (const id of input.blobIds) {
    const mark = input.marks.get(id);
    if (input.referenced.has(id)) {
      if (mark !== undefined) {
        plan.unmark.push(id);
      }
      continue;
    }
    const unmarked = mark === undefined || mark > input.now;
    if (unmarked) {
      plan.mark.push(id);
    }
    if (input.grace === 0 || (!unmarked && input.now - mark > input.grace)) {
      plan.expired.push(id);
    }
  }
  return plan;
}
