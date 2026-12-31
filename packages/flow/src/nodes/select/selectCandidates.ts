import type { CollectionItem } from "@/collections/types";
import { readSelectImage } from "./readSelectPicks";
import { sameSelectSource } from "./selectedOutput";
import type { SelectPick, SelectSource } from "./types";

export type SelectGroup = {
  key: string;
  label: string;
  order: number;
  candidates: SelectPick[];
};

/** Generator history groups by prompt ID. An ordered input keeps the sender's order. */
export function selectCandidates(
  source: SelectSource,
  items: readonly CollectionItem[],
  stored: readonly SelectPick[],
  groupByPrompt = true
): SelectGroup[] {
  const groups = new Map<string, SelectGroup>();
  const seen = new Set<string>();
  for (const entry of items) {
    const item = readSelectImage(entry);
    if (!item) {
      continue;
    }
    const retained = stored.find(
      (pick) =>
        sameSelectSource(source, pick) &&
        pick.item.versionId === item.versionId &&
        pick.item.index === item.index &&
        pick.item.payload.assetId === item.payload.assetId
    );
    const socketKey =
      retained?.socketKey ??
      JSON.stringify([
        source.sourceNodeId,
        source.sourceHandle,
        item.versionId,
        item.index,
        item.payload.assetId,
      ]);
    if (seen.has(socketKey)) {
      continue;
    }
    seen.add(socketKey);
    const prompt = groupByPrompt ? item.sequence : undefined;
    const key = prompt ? `prompt:${prompt.key}` : "images";
    const group = groups.get(key) ?? {
      key,
      label: prompt?.label || "Images",
      order: prompt?.order ?? Number.MAX_SAFE_INTEGER,
      candidates: [],
    };
    group.candidates.push({ ...source, socketKey, item });
    groups.set(key, group);
  }
  for (const group of groups.values()) {
    if (group.key !== "images") {
      group.candidates.sort(
        (a, b) =>
          (a.item.sequence?.take ?? 0) - (b.item.sequence?.take ?? 0) ||
          a.item.createdAt - b.item.createdAt ||
          (a.item.versionNumber ?? 0) - (b.item.versionNumber ?? 0)
      );
    }
  }
  return [...groups.values()].sort((a, b) => a.order - b.order);
}
