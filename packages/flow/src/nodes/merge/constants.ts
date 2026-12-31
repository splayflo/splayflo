import type { MergeSeparatorKind } from "./types";

export const MERGE_SEPARATOR_KINDS: readonly MergeSeparatorKind[] = [
  "blank-line",
  "newline",
  "space",
  "comma",
  "custom",
];

export const MERGE_SEPARATOR_VALUES: Readonly<
  Record<Exclude<MergeSeparatorKind, "custom">, string>
> = {
  "blank-line": "\n\n",
  newline: "\n",
  space: " ",
  comma: ", ",
};

export const MERGE_SEPARATOR_LABELS: Readonly<
  Record<MergeSeparatorKind, string>
> = {
  "blank-line": "Blank line",
  newline: "New line",
  space: "Space",
  comma: "Comma",
  custom: "Custom",
};
