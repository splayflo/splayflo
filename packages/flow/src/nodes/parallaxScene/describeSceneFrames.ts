import type { SceneFrames } from "./types";

/** The frame rows' words: "Not rendered yet", "Rendering…", their size, with "· out of date" after a change. */
export function describeSceneFrames({
  frames,
  rendering,
  current,
}: {
  frames: SceneFrames | null;
  rendering: boolean;
  current: boolean;
}): string {
  if (rendering) {
    return "Rendering…";
  }
  if (!frames) {
    return "Not rendered yet";
  }
  const size = `${frames.start.width}×${frames.start.height} PNG`;
  return current ? size : `${size} · out of date`;
}
