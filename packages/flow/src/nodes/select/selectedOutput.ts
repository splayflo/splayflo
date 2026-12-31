import type { CollectionItem } from "@/collections/types";
import { isRecord } from "@/utils/isRecord";
import { readSelectPicks } from "./readSelectPicks";
import { selectItemHandle } from "./selectItemHandle";
import type { SelectPick, SelectSource } from "./types";

// Like Chat's prompt projection, this is populated by the currently wired
// source and stays off disk. A persisted pick keeps the real image after the
// source's history compacts, but only the original connection can serve it.
export const SELECT_SOURCE = Symbol("select-source");
export type SelectNodeData = Record<string, unknown> & {
  [SELECT_SOURCE]?: SelectSource;
};

export function sameSelectSource(
  a: SelectSource | undefined,
  b: SelectSource | undefined
): boolean {
  return (
    a?.sourceNodeId === b?.sourceNodeId && a?.sourceHandle === b?.sourceHandle
  );
}
function projectedSource(data: unknown): SelectSource | undefined {
  if (!isRecord(data)) {
    return undefined;
  }
  const state: SelectNodeData = data;
  return state[SELECT_SOURCE];
}
function asOutput(pick: SelectPick): CollectionItem {
  return { ...pick.item, versionId: pick.socketKey };
}

export function readSelectedItems(data: unknown): readonly CollectionItem[] {
  const source = projectedSource(data);
  const picks = readSelectPicks(data);
  if (!source || picks.some((pick) => !sameSelectSource(pick, source))) {
    return [];
  }
  return picks.map(asOutput);
}

export function readSelectedItem(
  data: unknown,
  handle: string | null | undefined
): CollectionItem | undefined {
  if (!handle) {
    return undefined;
  }
  const source = projectedSource(data);
  const pick = readSelectPicks(data).find(
    (candidate) =>
      sameSelectSource(candidate, source) &&
      selectItemHandle(candidate.socketKey) === handle
  );
  return pick ? asOutput(pick) : undefined;
}
