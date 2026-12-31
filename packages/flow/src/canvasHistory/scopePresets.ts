import type { StepScope } from "./types";

const EMPTY_DATA: ReadonlyMap<string, readonly string[] | "all"> = new Map();

export const ALL_SCOPE: StepScope = {
  structure: true,
  order: true,
  data: "all",
};

// `order` is on: a fan-in reorder permutes the edges without changing the set.
export const STRUCTURE_SCOPE: StepScope = {
  structure: true,
  order: true,
  data: EMPTY_DATA,
};

export const NO_SCOPE: StepScope = {
  structure: false,
  order: false,
  data: EMPTY_DATA,
};

export function fieldScope(nodeId: string, keys: readonly string[]): StepScope {
  return {
    structure: false,
    order: false,
    data: new Map([[nodeId, keys]]),
  };
}
