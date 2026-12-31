export type SegmentCutoutMedia = {
  kind: "image";
  assetId: string;
  mime: "image/webp";
  size: number;
  name: string;
  width: number;
  height: number;
};

function positive(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

export function isSegmentCutoutMedia(
  value: unknown
): value is SegmentCutoutMedia {
  return (
    typeof value === "object" &&
    value !== null &&
    "kind" in value &&
    value.kind === "image" &&
    "mime" in value &&
    value.mime === "image/webp" &&
    "assetId" in value &&
    typeof value.assetId === "string" &&
    /^[0-9a-f]{64}$/.test(value.assetId) &&
    "name" in value &&
    typeof value.name === "string" &&
    value.name.length > 0 &&
    "size" in value &&
    positive(value.size) &&
    "width" in value &&
    positive(value.width) &&
    value.width <= 16_383 &&
    "height" in value &&
    positive(value.height) &&
    value.height <= 16_383 &&
    value.width * value.height <= 16_777_216
  );
}
