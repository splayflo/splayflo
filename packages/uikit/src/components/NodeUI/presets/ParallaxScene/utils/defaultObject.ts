import {
  DEFAULT_OBJECT_HEIGHT_SHARE,
  DEFAULT_OBJECT_WIDTH_SHARE,
  DEFAULT_OBJECT_XS,
} from "@/components/NodeUI/presets/ParallaxScene/constants";
import type {
  FrameView,
  PixelBox,
  WorldPlace,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";

/**
 * Where a moving thing opens: halfway between the nearest and farthest layer
 * in distance (their geometric mean), at the painting's center row. Seen from
 * home it spans 35% of the painting's width or 40% of its height, whichever
 * is smaller; the first, second and third open at the painting's middle,
 * quarter and three-quarter marks, and later ones start over. It is measured
 * against the painting, not the frame, so changing the output's shape never
 * moves or resizes it. `visible` is the box of its visible pixels.
 */
export function defaultObject({
  visible,
  view,
  nearest,
  farthest,
  ordinal,
}: {
  visible: PixelBox;
  view: Pick<FrameView, "painting" | "focal">;
  nearest: number;
  farthest: number;
  ordinal: number;
}): { size: number; place: WorldPlace } {
  const { painting, focal } = view;
  const z = Math.sqrt(nearest * farthest);
  const seenWidth = Math.min(
    DEFAULT_OBJECT_WIDTH_SHARE * painting.width,
    (DEFAULT_OBJECT_HEIGHT_SHARE * painting.height * visible.width) /
      Math.max(1, visible.height)
  );
  const share =
    DEFAULT_OBJECT_XS[ordinal % DEFAULT_OBJECT_XS.length] ??
    DEFAULT_OBJECT_XS[0] ??
    0.5;
  return {
    size: (seenWidth * z) / focal,
    place: { x: ((share - 0.5) * painting.width * z) / focal, y: 0, z },
  };
}
