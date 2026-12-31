import type { ClipEdit } from "@splayflo/flow";
import { buildEditSourceLayout } from "./buildEditSourceLayout";
import type { EditPicture, EditTiming } from "./types";

export type EditFrame = EditPicture & {
  /** Source seconds at this output tick, including time inside a held picture. */
  sourceTime: number;
};

/**
 * Sample presentation intervals at integer ticks.
 * The clock and its speed curve continue through clip boundaries.
 */
export function buildEditTimeline(
  timing: EditTiming,
  edits: readonly ClipEdit[],
  seamless: boolean,
  dropFinal: boolean
): EditFrame[] {
  const output: EditFrame[] = [];
  // WebCodecs timestamps can be rounded to a microsecond at either edge.
  const tolerance = timing.fps * 1e-6;
  let startTick = 0;
  for (const { clip, frame, speed, endTick } of buildEditSourceLayout(
    timing,
    edits,
    seamless,
    dropFinal
  ).slots) {
    while (output.length < endTick - tolerance) {
      // A tick inside the rounding tolerance can fall just before a
      // cut. Never start the new clip before its first retained sample.
      const elapsed = output.length - startTick;
      const offset =
        output.at(-1)?.clip === clip ? elapsed : Math.max(0, elapsed);
      const sourceTime =
        timing.tracks[clip].boundaries[frame] + (offset * speed) / timing.fps;
      output.push({ clip, frame, speed, sourceTime });
    }
    startTick = endTick;
  }
  return output;
}
