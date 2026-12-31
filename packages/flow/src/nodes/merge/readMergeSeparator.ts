import { MERGE_SEPARATOR_KINDS } from "./constants";
import type { MergeSeparatorKind } from "./types";

export function readMergeSeparator(value: unknown): MergeSeparatorKind {
  for (const kind of MERGE_SEPARATOR_KINDS) {
    if (kind === value) {
      return kind;
    }
  }

  return "blank-line";
}
