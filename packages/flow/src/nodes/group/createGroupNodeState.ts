import { GROUP_KIND } from "./constants";
import type { GroupNodeState } from "./types";

export function createGroupNodeState(): GroupNodeState {
  return {
    kind: GROUP_KIND,
    name: "",
    nameCleared: false,
  };
}
