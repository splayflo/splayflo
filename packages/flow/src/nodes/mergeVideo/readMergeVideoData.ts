import { toMediaRef } from "@/assets/toMediaRef";
import type { VideoMediaRef } from "./types";

/** Only Merge Video drops frames by default. Honor previously saved choices. */
export function readMergeVideoData(data: Record<string, unknown>): {
  seamless: boolean;
  loop: boolean;
  media: VideoMediaRef | null;
  renderKey: string | null;
} {
  const ref = toMediaRef(data.media);
  const dropFrames = data.kind !== "editVideo";
  return {
    seamless: typeof data.seamless === "boolean" ? data.seamless : dropFrames,
    loop: typeof data.loop === "boolean" ? data.loop : dropFrames,
    media: ref?.kind === "video" ? ref : null,
    renderKey: typeof data.renderKey === "string" ? data.renderKey : null,
  };
}
