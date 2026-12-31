import { toMediaRef } from "@/assets/toMediaRef";
import type { MediaRef } from "@/assets/types";
import type { CollectionItem } from "@/collections/types";
import type { SequencePair } from "@/nodes/sequences/types";
import type { PairMode } from "./types";

type Frame = {
  identity: readonly [string, number, string];
  image: Extract<MediaRef, { kind: "image" }>;
  label: string;
};

/** Incomplete endpoints block the sequence. Removing them would pair two unrelated neighbors. */
export function makeSequencePairs(
  items: readonly CollectionItem[],
  mode: PairMode
): readonly SequencePair[] {
  const frames: Frame[] = [];
  for (const item of items) {
    const image = toMediaRef(item.payload);
    if (item.datatype !== "image" || image?.kind !== "image") {
      return [];
    }
    const version =
      item.versionNumber === undefined ? "" : ` v${item.versionNumber}`;
    frames.push({
      identity: [item.versionId, item.index, image.assetId],
      image,
      label: item.sequence
        ? item.sequence.label + version
        : image.name || `Image ${frames.length + 1}`,
    });
  }

  const pairs: SequencePair[] = [];
  const occurrences = new Map<string, number>();
  for (const [index, from] of frames.entries()) {
    const to =
      mode === "each"
        ? from
        : (frames[index + 1] ??
          (mode === "loop" && frames.length > 1 ? frames[0] : undefined));
    if (!to) {
      continue;
    }
    const endpoints = JSON.stringify([from.identity, to.identity]);
    const occurrence = occurrences.get(endpoints) ?? 0;
    occurrences.set(endpoints, occurrence + 1);
    pairs.push({
      key: occurrence === 0 ? endpoints : `${endpoints}#${occurrence}`,
      label: `${from.label} → ${to.label}`,
      order: pairs.length,
      first: from.image,
      last: to.image,
    });
  }
  return pairs;
}
