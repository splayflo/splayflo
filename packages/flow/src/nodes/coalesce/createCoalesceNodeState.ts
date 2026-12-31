import type { CoalesceNodeState } from "./types";

export function createCoalesceNodeState(): CoalesceNodeState {
  return {
    kind: "coalesce",
    name: "",
    nameCleared: false,
    value: undefined,
    datatype: null,
  };
}
