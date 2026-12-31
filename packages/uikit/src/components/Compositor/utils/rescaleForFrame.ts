import { FRAME_PRESETS } from "@/components/Compositor/constants";
import type {
  CompositionScene,
  FramePresetId,
} from "@/components/Compositor/types";
import { mapAboutFrameCentre } from "./mapAboutFrameCentre";
import { rescaleMark } from "./rescaleMark";

export function rescaleForFrame(
  scene: CompositionScene,
  frame: FramePresetId
): CompositionScene {
  const from = FRAME_PRESETS[scene.frame];
  const to = FRAME_PRESETS[frame];
  const factor =
    Math.min(to.width, to.height) / Math.min(from.width, from.height);
  return {
    ...scene,
    frame,
    layers: scene.layers.map((layer) => ({
      ...layer,
      ...mapAboutFrameCentre(layer, from, to),
      width: layer.width * factor,
    })),
    marks: scene.marks.map((mark) => rescaleMark(mark, from, to)),
  };
}
