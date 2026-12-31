import { isRecord } from "./isRecord";

export type GenerationAudioTakeMedia = {
  kind: "audio";
  assetId: string;
  name: string;
  mime: "audio/mpeg" | "audio/wav";
  size: number;
  durationMs: number;
};

export type GenerationAudioTakeSlot = {
  position: number;
  trackId: string | null;
  title: string;
  diagnostic?: string;
} & (
  | { status: "ready"; media: GenerationAudioTakeMedia }
  | { status: "pending" | "unavailable" | "invalid"; media?: never }
);

export type GenerationAudioTakeSet = {
  taskId: string;
  primaryTrackId: string | null;
  slots: readonly GenerationAudioTakeSlot[];
};

export type GenerationAudioAttachment = {
  personId: string;
  world: string;
  canvasId: string;
  nodeId: string;
  incarnation: { client: number; clock: number };
  versionId: string;
  number: number;
  primaryAssetId: string;
  provenance: Readonly<Record<string, unknown>>;
  takeSet: GenerationAudioTakeSet;
};

const SHA256 = /^[0-9a-f]{64}$/;
export const HISTORY_AUDIO_TAKE_KEY_PREFIX = "audioTakes:";

function positive(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function isAudioTakeMedia(value: unknown): value is GenerationAudioTakeMedia {
  return (
    isRecord(value) &&
    value.kind === "audio" &&
    typeof value.assetId === "string" &&
    SHA256.test(value.assetId) &&
    typeof value.name === "string" &&
    value.name.length > 0 &&
    (value.mime === "audio/mpeg" || value.mime === "audio/wav") &&
    positive(value.size) &&
    Number.isSafeInteger(value.size) &&
    positive(value.durationMs)
  );
}

function isAudioTakeSlot(value: unknown): value is GenerationAudioTakeSlot {
  return (
    isRecord(value) &&
    positive(value.position) &&
    Number.isSafeInteger(value.position) &&
    value.position <= 16 &&
    (value.trackId === null ||
      (typeof value.trackId === "string" && value.trackId.length > 0)) &&
    typeof value.title === "string" &&
    (value.diagnostic === undefined || typeof value.diagnostic === "string") &&
    (value.status === "ready"
      ? value.trackId !== null && isAudioTakeMedia(value.media)
      : (value.status === "pending" ||
          value.status === "unavailable" ||
          value.status === "invalid") &&
        value.media === undefined)
  );
}

/** Reads the portable display shape. This shape alone confers no authority. */
export function isGenerationAudioTakeSet(
  value: unknown
): value is GenerationAudioTakeSet {
  if (
    !isRecord(value) ||
    typeof value.taskId !== "string" ||
    !value.taskId ||
    !(
      value.primaryTrackId === null || typeof value.primaryTrackId === "string"
    ) ||
    !Array.isArray(value.slots) ||
    value.slots.length < 1 ||
    value.slots.length > 16 ||
    !value.slots.every(isAudioTakeSlot)
  ) {
    return false;
  }
  let previous = 0;
  const usableIds = new Set<string>();
  for (const slot of value.slots) {
    if (slot.position <= previous) {
      return false;
    }
    previous = slot.position;
    if (slot.trackId !== null && slot.status !== "invalid") {
      if (usableIds.has(slot.trackId)) {
        return false;
      }
      usableIds.add(slot.trackId);
    }
  }
  return (
    value.primaryTrackId === null ||
    value.slots.some(
      (slot) => slot.status === "ready" && slot.trackId === value.primaryTrackId
    )
  );
}

export function readAttachedAudioTakes(
  attachment: unknown,
  version: Readonly<Record<string, unknown>>,
  canvasId: unknown,
  nodeId: unknown
): GenerationAudioTakeSet | undefined {
  if (
    !isRecord(attachment) ||
    attachment.versionId !== version.id ||
    attachment.number !== version.number ||
    attachment.canvasId !== canvasId ||
    attachment.nodeId !== nodeId ||
    !isRecord(version.media) ||
    version.media.kind !== "audio" ||
    version.media.assetId !== attachment.primaryAssetId ||
    !isGenerationAudioTakeSet(attachment.takeSet)
  ) {
    return undefined;
  }
  const { takeSet } = attachment;
  const primary = takeSet.slots.find(
    (slot) => slot.status === "ready" && slot.trackId === takeSet.primaryTrackId
  );
  return primary?.media?.assetId === attachment.primaryAssetId
    ? takeSet
    : undefined;
}
