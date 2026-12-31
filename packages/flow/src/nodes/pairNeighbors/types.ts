import type { ResolveSourceCollectionFn } from "@/collections/types";

export type PairMode = "adjacent" | "loop" | "each";
export type PairNeighborsConfig = {
  resolveSourceCollection: ResolveSourceCollectionFn;
};
