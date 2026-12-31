import type { ParallaxSize } from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";
import { layerKind } from "./layerKind";

type Group = { seed: ParallaxSize; members: Set<number> };

const area = (size: ParallaxSize) => size.width * size.height;

/**
 * The painting a scene's layers were cut from (spec, "Inputs"): the Scene
 * images are grouped around the largest image of each shape, largest first,
 * two shapes being the same within fal's 16 px rounding. The painting is the
 * group with the most images, ties going to the larger; its size is that
 * group's largest image. Every other image is of another shape and is drawn
 * covering the painting. An image still coming is neither.
 */
export function resolvePainting(images: readonly (ParallaxSize | null)[]): {
  painting: ParallaxSize | null;
  otherShape: readonly boolean[];
} {
  const candidates = images
    .flatMap((size, index) => (size === null ? [] : [{ size, index }]))
    .sort((a, b) => area(b.size) - area(a.size));
  const groups: Group[] = [];
  for (const candidate of candidates) {
    const group = groups.find(
      (existing) => layerKind(candidate.size, existing.seed) === "aligned"
    );
    if (group) {
      group.members.add(candidate.index);
    } else {
      groups.push({
        seed: candidate.size,
        members: new Set([candidate.index]),
      });
    }
  }
  let painting: Group | undefined;
  for (const group of groups) {
    // Groups were opened largest first, so a tie keeps the larger.
    if (!painting || group.members.size > painting.members.size) {
      painting = group;
    }
  }
  const inPainting = painting?.members ?? new Set<number>();
  return {
    painting: painting?.seed ?? null,
    otherShape: images.map(
      (size, index) => size !== null && !inPainting.has(index)
    ),
  };
}
