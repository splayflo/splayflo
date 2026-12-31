import type {
  ParallaxSize,
  SceneFrame,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";
import { drawOrder } from "@/components/NodeUI/presets/ParallaxScene/utils/drawOrder";
import type { ParallaxDrawContext } from "./sceneDrawContext";

/**
 * Draws one frame, back to front by distance from the camera. The card, the
 * editor, the empty-area check and the export all call this, so they cannot
 * disagree. `output` is the size drawn at; it has the frame's shape.
 */
export function drawScene(
  context: ParallaxDrawContext,
  {
    frame,
    progress,
    output,
    background,
  }: {
    frame: SceneFrame;
    /** Eased progress, 0 at Start and 1 at End. */
    progress: number;
    output: ParallaxSize;
    /** Fills the frame first; null leaves gaps transparent. */
    background: string | null;
  }
): void {
  context.setTransform(1, 0, 0, 1, 0, 0);
  if (background === null) {
    context.clearRect(0, 0, output.width, output.height);
  } else {
    context.fillStyle = background;
    context.fillRect(0, 0, output.width, output.height);
  }
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  // `output` has the frame's shape, so its view at this size gives every
  // matrix at this size.
  const drawn: SceneFrame = { ...frame, view: { ...frame.view, output } };
  for (const { row, m } of drawOrder(drawn, progress)) {
    context.setTransform(m.a, 0, 0, m.d, m.e, m.f);
    context.drawImage(row.image, 0, 0);
  }
  context.setTransform(1, 0, 0, 1, 0, 0);
}
