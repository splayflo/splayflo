import { MERGE_SEPARATOR_VALUES } from "./constants";
import type { MergeSeparatorKind } from "./types";

export function mergeSeparatorText(
  kind: MergeSeparatorKind,
  custom: string
): string {
  if (kind === "custom") {
    return custom;
  }

  return MERGE_SEPARATOR_VALUES[kind];
}
