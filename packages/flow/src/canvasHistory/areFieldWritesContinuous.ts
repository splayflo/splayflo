import { deepValueEqual } from "./deepValueEqual";
import type { StepChange } from "./types";

/**
 * Whether every field these writes touch was written in one unbroken chain:
 * each write starts from the value the write before it on that field left.
 * A gap means something outside the writes changed the field between two of
 * them, so the item holding them also holds that outside value.
 */
export function areFieldWritesContinuous(
  changes: readonly StepChange[]
): boolean {
  const lastTo = new Map<string, unknown>();
  for (const change of changes) {
    if (change.type !== "field") {
      continue;
    }
    const key = `${change.kind}|${change.element.id}|${change.field}`;
    if (lastTo.has(key) && !deepValueEqual(lastTo.get(key), change.from)) {
      return false;
    }
    lastTo.set(key, change.to);
  }
  return true;
}
