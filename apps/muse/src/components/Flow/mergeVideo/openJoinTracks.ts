import { checkJoinInputs } from "@splayflo/flow";
import {
  ALL_FORMATS,
  BlobSource,
  Input,
  type InputVideoTrack,
} from "mediabunny";

export type JoinTrack = {
  track: InputVideoTrack;
  width: number;
  height: number;
  fps: number;
  bitrate: number;
};
export type JoinTracks = {
  ok: true;
  tracks: JoinTrack[];
  width: number;
  height: number;
  fps: number;
  close: () => void;
};

/** Hands ownership of all the inputs to the caller only after every check passes. */
export async function openJoinTracks(
  blobs: readonly Blob[],
  signal: AbortSignal,
  mode: "merge" | "edit" = "merge"
): Promise<JoinTracks | { ok: false; error: string }> {
  const inputs: Input[] = [];
  const close = () => {
    for (const input of inputs) {
      input.dispose();
    }
  };
  let ready = false;
  try {
    const tracks: JoinTrack[] = [];
    for (const [i, blob] of blobs.entries()) {
      signal.throwIfAborted();
      try {
        const input = new Input({
          source: new BlobSource(blob),
          formats: ALL_FORMATS,
        });
        inputs.push(input);
        const track = await input.getPrimaryVideoTrack();
        if (!track) {
          throw new Error();
        }
        const stats = await track.computePacketStats();
        if (
          !(
            stats.averagePacketRate > 0 &&
            Number.isFinite(stats.averagePacketRate)
          )
        ) {
          throw new Error();
        }
        tracks.push({
          track,
          width: track.displayWidth,
          height: track.displayHeight,
          fps: stats.averagePacketRate,
          bitrate: stats.averageBitrate,
        });
      } catch {
        return {
          ok: false,
          error: `Input ${i + 1} could not be read as a video`,
        };
      }
    }
    // The editor fits later pictures into the first video's frame and
    // resamples their clocks. A straight merge remains lossless in geometry.
    const checked = checkJoinInputs(
      mode === "edit" ? tracks.slice(0, 1) : tracks
    );
    if (!checked.ok) {
      return checked;
    }
    for (const [i, { track }] of tracks.entries()) {
      if (!(await track.canDecode().catch(() => false))) {
        return {
          ok: false,
          error: `This browser cannot decode input ${i + 1}`,
        };
      }
    }
    signal.throwIfAborted();
    ready = true;
    return { ...checked, tracks, close };
  } finally {
    if (!ready) {
      close();
    }
  }
}
