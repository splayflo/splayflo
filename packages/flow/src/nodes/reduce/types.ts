import type {
  CollectionItem,
  ResolveSourceCollectionFn,
} from "@/collections/types";

export type ReduceSelectorKind = "newest" | "oldest" | "at" | "newestN" | "all";

/** `n` is read only by the "at" and "newestN" kinds; others ignore it. */
export type ReduceSelector = {
  kind: ReduceSelectorKind;
  n: number;
};

export type ReduceNodeState = {
  kind: "reduce";
  name: string;
  nameCleared: boolean;
  selector: ReduceSelectorKind;
  n: number;
  value: unknown;
  datatype: string | null;
  count: number;
};

export type ReduceNodeConfig = {
  inHandle: string;
  outHandle: string;
  resolveSourceCollection: ResolveSourceCollectionFn;
};

export type ReduceStateInput = { isWired: boolean; hasValue: boolean };

export type ReduceResult = {
  items: readonly CollectionItem[];
  datatype: string | null;
};
