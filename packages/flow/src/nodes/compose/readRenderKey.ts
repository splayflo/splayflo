import { isRecord } from "@/utils/isRecord";

/**
 * The `renderKey` a picture carries: the string field of a record, or of an
 * array's single element. A source that draws its own pictures (3D Model's
 * View) names each by what its pixels come from, because two devices drawing
 * the same thing make different files.
 */
export function readRenderKey(value: unknown): string | null {
  if (Array.isArray(value)) {
    return value.length === 1 ? readRenderKey(value[0]) : null;
  }
  if (isRecord(value) && typeof value.renderKey === "string") {
    return value.renderKey === "" ? null : value.renderKey;
  }
  return null;
}
