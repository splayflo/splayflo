import { mergedVideoName } from "@/media/mergedVideoName";
import { buildMediaRef } from "@/nodes/llm/buildMediaRef";
import type { FlowStorage } from "@/storage/types";
import type {
  ClipEdit,
  EditSequenceAudio,
  JoinVideosFn,
  RenderArrangement,
  VideoMediaRef,
} from "./types";

export type RenderMergedVideoArgs = {
  /** The inputs' videos, in wire order. */
  inputs: readonly VideoMediaRef[];
  edits?: readonly ClipEdit[];
  audio?: EditSequenceAudio;
  arrangement?: RenderArrangement;
  seamless: boolean;
  loop: boolean;
  joinVideos: JoinVideosFn;
  media: FlowStorage["media"];
  signal: AbortSignal;
  now: () => number;
};

export type RenderMergedVideoOutcome =
  | { kind: "done"; media: VideoMediaRef }
  | { kind: "failed"; error: string }
  | { kind: "aborted" };

/**
 * Reads the inputs from storage, joins them, and stores the result. Never
 * rejects: an abort, at any point before the result is stored, is "aborted"
 * and stores nothing.
 */
export async function renderMergedVideo(
  args: RenderMergedVideoArgs
): Promise<RenderMergedVideoOutcome> {
  try {
    const snapshot = structuredClone({
      inputs: args.inputs,
      edits: args.edits,
      audio: args.edits ? args.audio : undefined,
      arrangement: args.edits ? args.arrangement : undefined,
      seamless: args.seamless,
      loop: args.loop,
    });
    args.signal.throwIfAborted();
    const blobs: Blob[] = [];
    for (const [position, input] of snapshot.inputs.entries()) {
      const blob = await args.media.get(input.assetId);
      args.signal.throwIfAborted();
      if (blob === undefined) {
        return {
          kind: "failed",
          error: `Input ${position + 1} is no longer stored`,
        };
      }
      blobs.push(blob);
    }
    const joined = await args.joinVideos({
      inputs: blobs,
      edits: snapshot.edits,
      ...(snapshot.arrangement && { arrangement: snapshot.arrangement }),
      ...(snapshot.audio && {
        audio: { settings: snapshot.audio, getBlob: args.media.get },
      }),
      seamless: snapshot.seamless,
      loop: snapshot.loop,
      signal: args.signal,
    });
    if (args.signal.aborted) {
      return { kind: "aborted" };
    }
    if (!joined.ok) {
      return { kind: "failed", error: joined.error };
    }
    const blob =
      joined.blob.type === "video/mp4"
        ? joined.blob
        : new Blob([joined.blob], { type: "video/mp4" });
    // Per device and recomputed from the inputs, and every change of the
    // wires makes a new one: never sent to the server (media store spec,
    // Decisions row 5).
    const assetId = await args.media.put(blob, { deviceOnly: true });
    args.signal.throwIfAborted();
    const ref = buildMediaRef({
      assetId,
      blob,
      kind: "video",
      decoded: {
        width: joined.width,
        height: joined.height,
        durationMs: joined.durationMs,
      },
      name: mergedVideoName(args.now()),
    });
    if (ref?.kind !== "video") {
      return {
        kind: "failed",
        error: "The joined video has no usable size or length",
      };
    }
    return { kind: "done", media: ref };
  } catch (error) {
    if (args.signal.aborted) {
      return { kind: "aborted" };
    }
    return {
      kind: "failed",
      error:
        error instanceof Error
          ? error.message
          : "The videos could not be joined",
    };
  }
}
