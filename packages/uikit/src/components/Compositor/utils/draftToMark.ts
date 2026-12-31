import { MIN_DRAG_SCREEN_PX } from "@/components/Compositor/constants";
import type {
  CompositionMark,
  DraftShape,
  DrawStyle,
} from "@/components/Compositor/types";
import { normalizeBox } from "./normalizeBox";
import { thinStroke } from "./thinStroke";

/** The mark a finished draft makes, or undefined when it is too small to keep. */
export function draftToMark(
  draft: DraftShape,
  style: DrawStyle,
  scale: number,
  id: string
): CompositionMark | undefined {
  const base = {
    id,
    color: style.color,
    lineWidth: style.lineWidth,
    note: "",
    hidden: false,
  };
  const dragged =
    Math.hypot(
      draft.current.x - draft.start.x,
      draft.current.y - draft.start.y
    ) * scale;
  switch (draft.tool) {
    case "pen": {
      const points = thinStroke(draft.points);
      return points.length >= 4
        ? { ...base, kind: "stroke", points }
        : undefined;
    }
    case "arrow":
      return dragged < MIN_DRAG_SCREEN_PX
        ? undefined
        : { ...base, kind: "arrow", from: draft.start, to: draft.current };
    default: {
      const box = normalizeBox(draft.start, draft.current);
      if (dragged < MIN_DRAG_SCREEN_PX || box.width === 0 || box.height === 0) {
        return undefined;
      }
      return { ...base, kind: draft.tool, ...box, rotation: 0 };
    }
  }
}
