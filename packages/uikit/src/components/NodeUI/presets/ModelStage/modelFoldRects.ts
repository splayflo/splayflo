import type { ModelRect } from "./types";

/**
 * Where the live view's last frame sits as the view folds back into the
 * card, as percentages of the folding shell: from where the live canvas was
 * in the open view (`area`, shares of it), to where the frame must be in the
 * card's stage so its crop lands exactly on the picture the card then shows
 * (the crop fitted whole and centered in `box`, the card's picture box, in
 * pixels of the stage `surface`). Folding between the two, the model shrinks
 * from the live view's framing to the View's.
 */
export function modelFoldRects({
  area,
  frame,
  crop,
  box,
  surface,
}: {
  area: ModelRect;
  frame: { width: number; height: number };
  crop: ModelRect;
  box: ModelRect;
  surface: { width: number; height: number };
}): { from: ModelRect; to: ModelRect } {
  const scale = Math.min(box.width / crop.width, box.height / crop.height);
  const left =
    box.left + (box.width - crop.width * scale) / 2 - crop.left * scale;
  const top =
    box.top + (box.height - crop.height * scale) / 2 - crop.top * scale;
  return {
    from: {
      left: area.left * 100,
      top: area.top * 100,
      width: area.width * 100,
      height: area.height * 100,
    },
    to: {
      left: (left / surface.width) * 100,
      top: (top / surface.height) * 100,
      width: ((frame.width * scale) / surface.width) * 100,
      height: ((frame.height * scale) / surface.height) * 100,
    },
  };
}
