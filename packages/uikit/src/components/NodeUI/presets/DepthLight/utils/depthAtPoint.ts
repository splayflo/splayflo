import type {
  DepthLightField,
  DepthLightPoint,
} from "@/components/NodeUI/presets/DepthLight/DepthLight.types";

/** The depth under a fraction of the picture, 0–1 from its top-left corner: the nearest sample, clamped to the field. */
export function depthAtPoint(
  field: DepthLightField,
  point: DepthLightPoint
): number {
  const column = Math.min(
    field.width - 1,
    Math.max(0, Math.floor(point.x * field.width))
  );
  const row = Math.min(
    field.height - 1,
    Math.max(0, Math.floor(point.y * field.height))
  );
  return field.values[row * field.width + column] ?? 1;
}
