import type { CollectionItem } from "@/collections/types";
import type {
  FlowLlmHistoryRecord,
  FlowLlmHistoryVersion,
} from "@/llmHistory/types";
import type { SequencePair } from "@/nodes/sequences/types";
import { isRecord } from "@/utils/isRecord";

export type ClipSelectionRow = {
  pair: SequencePair;
  versions: readonly FlowLlmHistoryVersion[];
  /** An override names a concrete history version in this cut. */
  override: string | undefined;
  overrideKey: string;
  chosen: FlowLlmHistoryVersion | undefined;
};

/** Each cut resolves a version for every current pair, or sends no clips. */
export function planSequenceClips(
  pairs: readonly SequencePair[],
  history: FlowLlmHistoryRecord | null,
  cut: unknown,
  overrides: unknown
) {
  const take =
    typeof cut === "number" && Number.isSafeInteger(cut) && cut > 0
      ? cut
      : null;
  const takes = new Set<number>();
  if (take !== null) {
    takes.add(take);
  }
  const items: CollectionItem[] = [];
  const rows: ClipSelectionRow[] = [];
  const versionsByPair = new Map<string, FlowLlmHistoryVersion[]>();
  for (const version of history?.versions ?? []) {
    const tag = version.gen.sequence;
    if (tag?.kind !== "pair" || version.media?.kind !== "video") {
      continue;
    }
    const versions = versionsByPair.get(tag.key);
    if (versions) {
      versions.push(version);
    } else {
      versionsByPair.set(tag.key, [version]);
    }
  }
  for (const pair of pairs) {
    const versions = versionsByPair.get(pair.key) ?? [];
    // A run landing late does not make its earlier take the latest one.
    versions.sort(
      (a, b) =>
        (b.gen.sequence?.take ?? 0) - (a.gen.sequence?.take ?? 0) ||
        b.number - a.number
    );
    for (const version of versions) {
      const versionTake = version.gen.sequence?.take;
      if (versionTake !== undefined) {
        takes.add(versionTake);
      }
    }
    // Keep different cuts' substitutions separate when switching between them.
    const overrideKey = JSON.stringify([take, pair.key]);
    const value = isRecord(overrides) ? overrides[overrideKey] : undefined;
    const override = typeof value === "string" ? value : undefined;
    const chosen = override
      ? versions.find((v) => v.id === override)
      : take === null
        ? versions[0]
        : versions.find((v) => v.gen.sequence?.take === take);
    rows.push({ pair, versions, override, overrideKey, chosen });
    if (chosen?.media?.kind === "video") {
      items.push({
        versionId: chosen.id,
        versionNumber: chosen.number,
        index: 0,
        datatype: "video",
        payload: chosen.media,
        createdAt: chosen.finishedAt,
        mock: chosen.gen.mock,
        modelName: chosen.gen.modelName,
        sequence: chosen.gen.sequence,
      });
    }
  }
  return {
    take,
    takes: [...takes].sort((a, b) => a - b),
    rows,
    readyCount: items.length,
    clips: items.length === pairs.length ? items : [],
  };
}
