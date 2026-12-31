import type { ReduceNodeState } from "./types";

export function createReduceNodeState(): ReduceNodeState {
  return {
    kind: "reduce",
    name: "",
    nameCleared: false,
    selector: "newest",
    n: 1,
    value: undefined,
    datatype: null,
    count: 0,
  };
}
