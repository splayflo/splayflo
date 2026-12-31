import type { MediaRef } from "@/assets/types";
import type {
  CollectionItem,
  ResolveSourceCollectionFn,
} from "@/collections/types";

export type SelectImage = CollectionItem & {
  datatype: "image";
  payload: Extract<MediaRef, { kind: "image" }>;
};

export type SelectSource = {
  sourceNodeId: string;
  sourceHandle: string | null;
};

export type SelectPick = SelectSource & {
  /** Survives reordering, compaction and clipboard source-node remapping. */
  socketKey: string;
  item: SelectImage;
};

export type SelectNodeConfig = {
  resolveSourceCollection: ResolveSourceCollectionFn;
};
