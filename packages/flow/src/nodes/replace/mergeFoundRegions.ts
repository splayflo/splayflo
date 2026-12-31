import type { ReplaceRegion } from "@splayflo/uikit";
/** Finding adds suggestions; it never overwrites a manual adjustment or an existing association. */
export function mergeFoundRegions(
  current: readonly ReplaceRegion[],
  found: readonly ReplaceRegion[]
): ReplaceRegion[] {
  const result = current.map((region) => ({ ...region }));
  for (const region of found) {
    // A response can contain overlapping objects and their parts; compare prior areas only.
    const duplicate = current.some((existing) => {
      if (existing.id === region.id) {
        return true;
      }
      const intersection =
        Math.max(
          0,
          Math.min(existing.x + existing.width, region.x + region.width) -
            Math.max(existing.x, region.x)
        ) *
        Math.max(
          0,
          Math.min(existing.y + existing.height, region.y + region.height) -
            Math.max(existing.y, region.y)
        );
      return (
        intersection /
          (existing.width * existing.height +
            region.width * region.height -
            intersection) >
        0.5
      );
    });
    if (!duplicate) {
      result.push({ ...region });
    }
  }
  return result;
}
