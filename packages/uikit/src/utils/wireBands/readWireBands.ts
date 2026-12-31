import type { WireBand, WireBandPreview } from "./types";

/** Untrusted saved edge data; malformed ties never poison the SVG or router. */
export function readWireBands(
  value: unknown,
  preview: WireBandPreview = null
): WireBand[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const bands: WireBand[] = [];
  const seen = new Set<string>();
  const items: unknown[] = value;
  for (const item of items) {
    if (
      typeof item !== "object" ||
      item === null ||
      !("id" in item && typeof item.id === "string" && item.id.length > 0) ||
      !("x" in item && typeof item.x === "number" && Number.isFinite(item.x)) ||
      !("y" in item && typeof item.y === "number" && Number.isFinite(item.y)) ||
      !(
        "offset" in item &&
        typeof item.offset === "number" &&
        Number.isFinite(item.offset)
      ) ||
      seen.has(item.id)
    ) {
      continue;
    }
    seen.add(item.id);
    bands.push({
      id: item.id,
      x: preview && preview.id === item.id ? preview.x : item.x,
      y: preview && preview.id === item.id ? preview.y : item.y,
      offset: item.offset,
    });
  }
  return bands;
}
