import { OPAQUE_ALPHA } from "@/components/NodeUI/presets/ParallaxScene/constants";

/**
 * Median depth (0 near … 255 far) of each layer, front to back, over the
 * pixels it showed in the painting: its own opaque pixels minus those a
 * nearer layer covers. A generated fill hidden behind a nearer layer has no
 * depth of its own; there the map shows the object in front.
 *
 * A null alpha is a sprite: it was not in the painting, so it is neither
 * measured nor hides anything. A layer showing fewer than `minPixels` gets
 * null.
 */
export function measureVisibleDepth(
  alphas: readonly (ArrayLike<number> | null)[],
  depth: ArrayLike<number>,
  minPixels: number
): (number | null)[] {
  const covered = new Uint8Array(depth.length);
  return alphas.map((alpha) => {
    if (alpha === null) {
      return null;
    }
    const histogram = new Uint32Array(256);
    let count = 0;
    for (let index = 0; index < depth.length; index++) {
      if ((alpha[index] ?? 0) < OPAQUE_ALPHA) {
        continue;
      }
      if (covered[index] === 0) {
        const value = Math.min(255, Math.max(0, Math.round(depth[index] ?? 0)));
        histogram[value] = (histogram[value] ?? 0) + 1;
        count += 1;
      }
      covered[index] = 1;
    }
    if (count < minPixels) {
      return null;
    }
    const middle = Math.ceil(count / 2);
    let seen = 0;
    for (let value = 0; value < 256; value++) {
      seen += histogram[value] ?? 0;
      if (seen >= middle) {
        return value;
      }
    }
    return 255;
  });
}
