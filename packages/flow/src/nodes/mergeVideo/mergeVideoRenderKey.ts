import { fingerprintText } from "@/utils/fingerprintText";
import type { ClipEdit, EditSequenceAudio, RenderArrangement } from "./types";

/** Names one join: the switches and each input's asset, in wire order. */
export function mergeVideoRenderKey({
  seamless,
  loop,
  edits,
  audio,
  arrangement,
  assetIds,
}: {
  audio?: EditSequenceAudio;
  arrangement?: RenderArrangement;
  edits?: readonly ClipEdit[];
  seamless: boolean;
  loop: boolean;
  assetIds: readonly string[];
}): string {
  return fingerprintText(
    JSON.stringify({
      seamless,
      loop,
      assetIds,
      edits,
      arrangement: edits ? arrangement : undefined,
      audioVersion: edits ? 3 : undefined,
      audio: edits
        ? (audio ?? { version: 1, soundtrack: null, effects: [] })
        : undefined,
    })
  );
}
