import type { CollectionItem } from "@/collections/types";
import { isRecord } from "@/utils/isRecord";

// A projection of the mounted generator's history and current upstream pairs.
// Symbol keys are skipped by canvas serialization, copy and sync.
export const SEQUENCE_CLIPS = Symbol("sequence-clips");
export type SequenceClipsData = Record<string, unknown> & {
  [SEQUENCE_CLIPS]?: readonly CollectionItem[];
};

const EMPTY_CLIPS: readonly CollectionItem[] = [];

export function readSequenceClips(data: unknown): readonly CollectionItem[] {
  if (!isRecord(data)) {
    return EMPTY_CLIPS;
  }
  const source: SequenceClipsData = data;
  return source[SEQUENCE_CLIPS] ?? EMPTY_CLIPS;
}
