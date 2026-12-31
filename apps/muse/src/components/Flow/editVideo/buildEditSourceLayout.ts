import type { ClipEdit } from "@splayflo/flow";
import { EDIT_EASING } from "@splayflo/flow";
import type {
  EditSourceAnchor,
  EditSourceLayout,
  EditSourceSlot,
  EditTiming,
} from "./types";

/** Prepare every retained source picture, including those skipped at fast rates. */
export function buildEditSourceLayout(
  timing: EditTiming,
  edits: readonly ClipEdit[],
  seamless: boolean,
  dropFinal: boolean
): EditSourceLayout {
  const spans = timing.tracks.map(({ boundaries }, clip) => {
    const count = Math.max(0, boundaries.length - 1);
    const head = Math.min(edits[clip]?.head ?? 0, Math.max(0, count - 1));
    const tail = Math.min(
      edits[clip]?.tail ?? 0,
      Math.max(0, count - head - 1)
    );
    return { start: head + Number(seamless && clip > 0), end: count - tail };
  });
  const last = spans.findLast((span) => span.end > span.start);
  if (dropFinal && last) {
    last.end -= 1;
  }

  const anchors: EditSourceAnchor[] = [];
  let offset = 0;
  for (const [clip, span] of spans.entries()) {
    for (const point of edits[clip]?.points ?? []) {
      // The omitted incoming copy still controls the outgoing shared picture.
      const shared =
        seamless && clip > 0 && offset > 0 && point.frame === span.start - 1;
      if (shared || (point.frame >= span.start && point.frame < span.end)) {
        const ordinal = offset + point.frame - span.start;
        if (anchors.at(-1)?.ordinal === ordinal) {
          anchors.pop();
        }
        anchors.push({ ordinal, clip, point: { ...point } });
      }
    }
    offset += Math.max(0, span.end - span.start);
  }

  const slots: EditSourceSlot[] = [];
  let cursor = 0;
  let time = 0;
  for (const [clip, span] of spans.entries()) {
    for (let frame = span.start; frame < span.end; frame++) {
      const position = slots.length;
      while (
        cursor + 1 < anchors.length &&
        anchors[cursor + 1].ordinal <= position
      ) {
        cursor++;
      }
      const from = anchors[cursor];
      const to = anchors[cursor + 1];
      let speed = from?.point.speed ?? 1;
      if (from && to && position > from.ordinal) {
        const t = (position - from.ordinal) / (to.ordinal - from.ordinal);
        const weight =
          from.point.easing === EDIT_EASING.smooth ? t * t * (3 - 2 * t) : t;
        speed += (to.point.speed - from.point.speed) * weight;
      }
      const bounds = timing.tracks[clip].boundaries;
      const ticks = (bounds[frame + 1] - bounds[frame]) * timing.fps;
      time += ticks / speed;
      slots.push({ clip, frame, speed, endTick: time });
    }
  }
  return { slots, anchors, spans };
}
