import type { GenerationAudioTakeSet } from "@splayflo/sync";
import { isRecord } from "@/utils/isRecord";
import type { FlowLlmHistoryVersion } from "./types";

export function selectedAudioTrackId(
  takes: GenerationAudioTakeSet,
  versionId: string,
  choices: unknown
): string | null {
  const choice =
    isRecord(choices) && Object.hasOwn(choices, versionId)
      ? choices[versionId]
      : undefined;
  return typeof choice === "string" &&
    takes.slots.some(
      (slot) => slot.status === "ready" && slot.trackId === choice
    )
    ? choice
    : takes.primaryTrackId;
}

export function effectiveLlmVersionMedia(
  version: FlowLlmHistoryVersion | null | undefined,
  choices?: unknown
) {
  const takes = version?.audioTakes;
  if (!takes || version.media?.kind !== "audio") {
    return version?.media;
  }
  const trackId = selectedAudioTrackId(takes, version.id, choices);
  return (
    takes.slots.find(
      (slot) => slot.status === "ready" && slot.trackId === trackId
    )?.media ?? version.media
  );
}
