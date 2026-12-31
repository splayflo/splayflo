import { MERGE_SEPARATOR_KINDS } from "./constants";
import type { MergeNodeState } from "./types";

export function createMergeNodeState(): MergeNodeState {
  return {
    kind: "merge",
    name: "",
    nameCleared: false,
    separator: MERGE_SEPARATOR_KINDS[0] ?? "blank-line",
    customSeparator: "",
    value: "",
    datatype: null,
  };
}
