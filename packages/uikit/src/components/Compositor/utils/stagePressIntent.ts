import { DRAWING_TOOLS } from "@/components/Compositor/constants";
import type { CompositorTool } from "@/components/Compositor/types";

export type StagePressIntent = "pan" | "clear" | "draw" | "none";

export type StagePress = {
  readOnly: boolean;
  /** A layer is being cropped. */
  crop: boolean;
  tool: CompositorTool;
  /** Space is held or the middle button is pressed. */
  panning: boolean;
  /** The press landed on empty workspace or the frame's background, not on an item. */
  onEmpty: boolean;
};

/**
 * What a press on the stage itself does. A press on an item with the select
 * tool is the item's own handler's (it selects, also in read-only); this
 * decides the rest. Read-only never draws, but an empty click still clears
 * the selection, as it does in editable mode.
 */
export function stagePressIntent({
  readOnly,
  crop,
  tool,
  panning,
  onEmpty,
}: StagePress): StagePressIntent {
  if (panning || tool === "pan") {
    return "pan";
  }
  if (crop) {
    return "none";
  }
  if (!readOnly && DRAWING_TOOLS.some((name) => name === tool)) {
    return "draw";
  }
  return onEmpty ? "clear" : "none";
}
