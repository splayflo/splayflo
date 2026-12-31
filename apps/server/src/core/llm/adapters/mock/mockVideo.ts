import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { GatewayVideoPort } from "@/core/llm/video/types";
import { mockDelayMs } from "./mockDelayMs";

const FIXTURE = join(import.meta.dir, "fixtures", "sample.mp4");

let cached: Uint8Array | undefined;

/** Read once, then serve from memory: the bytes never change. */
function fixtureBytes(): Uint8Array {
  cached ??= new Uint8Array(readFileSync(FIXTURE));
  return cached;
}

/**
 * Duration, resolution, and audio settings are ignored — the fixture is a real
 * 2s H.264 MP4 a browser `<video>` can play, and every request gets it. A
 * single-video contract (interpolation) gets its own video back instead.
 */
export const mockVideoPort: GatewayVideoPort = {
  kind: "synchronous",
  async generate(input, signal) {
    if (signal.aborted) {
      return { ok: false, certainty: "rejected", error: "Aborted" };
    }
    const delay = mockDelayMs();
    if (delay > 0) {
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
    if (signal.aborted) {
      return { ok: false, certainty: "rejected", error: "Aborted" };
    }
    // Interpolation proves the round trip: the clip that was submitted comes
    // back. The banner already says mock answers are fake; the rate is unchanged.
    if (
      input.kind === "contract" &&
      input.accepted.contract.strategy.id === "single-video"
    ) {
      const [video] = input.accepted.videos.values();
      if (!video) {
        return { ok: false, certainty: "rejected", error: "No Source video" };
      }
      return { ok: true, bytes: video.data, mediaType: video.mime };
    }
    return { ok: true, bytes: fixtureBytes(), mediaType: "video/mp4" };
  },
};
