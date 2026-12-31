import type { SceneMove } from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";

/**
 * The moment each exported frame shows, in seconds.
 *
 * A single pass includes both endpoints. A ping-pong loop stops one step
 * before the start pose so the next loop does not repeat the first frame.
 */
export function clipFrameTimes(
  clip: Pick<SceneMove, "duration" | "loop">,
  fps: number
): number[] {
  if (clip.loop === "ping-pong") {
    const length = clip.duration * 2;
    const count = Math.max(2, Math.round(length * fps));
    return Array.from(
      { length: count },
      (_, index) => (index * length) / count
    );
  }
  const count = Math.max(2, Math.round(clip.duration * fps));
  return Array.from(
    { length: count },
    (_, index) => (index * clip.duration) / (count - 1)
  );
}
