import type { MergeWire } from "./types";

export function mergeWiresEqual(
  a: readonly MergeWire[],
  b: readonly MergeWire[]
): boolean {
  if (a.length !== b.length) {
    return false;
  }

  for (let index = 0; index < a.length; index += 1) {
    const left = a[index];
    const right = b[index];
    if (
      left === undefined ||
      right === undefined ||
      left.edgeId !== right.edgeId ||
      left.source !== right.source ||
      left.sourceHandle !== right.sourceHandle ||
      left.index !== right.index ||
      left.loops !== right.loops
    ) {
      return false;
    }
  }

  return true;
}
