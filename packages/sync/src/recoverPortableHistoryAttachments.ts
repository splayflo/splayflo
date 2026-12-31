import * as Y from "yjs";
import {
  type GenerationAudioTakeSet,
  HISTORY_AUDIO_TAKE_KEY_PREFIX,
  isGenerationAudioTakeSet,
  readAttachedAudioTakes,
} from "./generationAudioTakes";
import { isRecord } from "./isRecord";
import { isSameJson } from "./isSameJson";
import { readRetainedHistoryMedia } from "./readRetainedHistoryMedia";

function mergeTakes(
  existing: unknown,
  incoming: GenerationAudioTakeSet,
  primaryAssetId: unknown
): GenerationAudioTakeSet {
  if (
    !(
      isGenerationAudioTakeSet(existing) &&
      existing.slots.some(
        (slot) =>
          slot.status === "ready" &&
          slot.trackId === existing.primaryTrackId &&
          slot.media.assetId === primaryAssetId
      )
    )
  ) {
    return incoming;
  }
  if (
    existing.taskId !== incoming.taskId ||
    existing.primaryTrackId !== incoming.primaryTrackId ||
    existing.slots.length !== incoming.slots.length ||
    existing.slots.some((slot, index) => {
      const other = incoming.slots[index];
      return (
        !other ||
        slot.position !== other.position ||
        slot.trackId !== other.trackId ||
        slot.title !== other.title
      );
    })
  ) {
    return existing;
  }
  return {
    ...existing,
    slots: existing.slots.map((slot, index) => {
      const other = incoming.slots[index];
      return slot.status !== "ready" && other?.status === "ready"
        ? other
        : slot;
    }),
  };
}

/** A refill can contribute display data to a live matching version with no local authority. */
export function recoverPortableHistoryAttachments(args: {
  versions: Y.Map<unknown>;
  canvasId: string;
  nodeId: string;
  delivered: ReadonlyMap<string, number> | undefined;
  authority: Y.Map<unknown>;
  authorityChanges: ReadonlySet<string | null> | undefined;
  trustedAuthority: ReadonlyMap<string, unknown> | undefined;
  retained: Y.Map<unknown> | null;
  retainedChanges: Iterable<string | null>;
  trustedRetained: ReadonlyMap<string, unknown> | undefined;
}) {
  const {
    versions,
    canvasId,
    nodeId,
    delivered,
    authority,
    authorityChanges,
    trustedAuthority,
    retained,
    retainedChanges,
    trustedRetained,
  } = args;
  const ids = new Set<string>();
  for (const key of authorityChanges ?? []) {
    if (key?.startsWith(HISTORY_AUDIO_TAKE_KEY_PREFIX)) {
      ids.add(key.slice(HISTORY_AUDIO_TAKE_KEY_PREFIX.length));
    }
  }
  for (const id of retainedChanges) {
    if (id !== null) {
      ids.add(id);
    }
  }
  for (const id of ids) {
    const key = `${HISTORY_AUDIO_TAKE_KEY_PREFIX}${id}`;
    const version = versions.get(id);
    if (
      delivered?.has(id) ||
      trustedAuthority?.has(key) ||
      trustedRetained?.has(id) ||
      !(version instanceof Y.Map)
    ) {
      continue;
    }
    const fields: Record<string, unknown> = { ...version.toJSON(), id };
    if (authorityChanges?.has(key) && isRecord(fields.media)) {
      const incoming = readAttachedAudioTakes(
        authority.get(key),
        fields,
        canvasId,
        nodeId
      );
      if (incoming) {
        const merged = mergeTakes(
          fields.audioTakes,
          incoming,
          fields.media.assetId
        );
        if (!isSameJson(fields.audioTakes, merged)) {
          version.set("audioTakes", merged);
        }
      }
    }
    const hashes = readRetainedHistoryMedia(retained?.get(id), fields.media);
    if (hashes.length > 0 && isRecord(fields.gen)) {
      const existing: unknown[] = Array.isArray(fields.gen.retainedOutputAssets)
        ? fields.gen.retainedOutputAssets
        : [];
      const known = new Set(
        existing.flatMap((item) => (isRecord(item) ? [item.assetId] : []))
      );
      const extra = [...new Set(hashes)].filter(
        (assetId) => !known.has(assetId)
      );
      if (extra.length > 0) {
        version.set("gen", {
          ...fields.gen,
          retainedOutputAssets: [
            ...existing,
            ...extra.map((assetId) => ({ assetId })),
          ],
        });
      }
    }
  }
}
