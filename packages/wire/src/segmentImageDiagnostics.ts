export const SEGMENT_IMAGE_NO_MATCH = "segment_image_no_match";
export const SEGMENT_IMAGE_INVALID_RESULT = "segment_image_invalid_result";

const messages = {
  segment_image_upright:
    "Export an upright still image and connect it to Image.",
  segment_image_dimensions:
    "Image is too large in pixels. Use a smaller image.",
  [SEGMENT_IMAGE_NO_MATCH]: "No objects found",
  [SEGMENT_IMAGE_INVALID_RESULT]: "SAM 3 returned an invalid mask.",
};

export type SegmentImageDiagnostic = keyof typeof messages;
export const SEGMENT_IMAGE_ADMISSION_FALLBACK =
  "Use a readable still PNG, JPEG, or WebP and enter an object to find.";

export function isSegmentImageDiagnostic(
  value: unknown
): value is SegmentImageDiagnostic {
  return typeof value === "string" && Object.hasOwn(messages, value);
}

export function segmentImageDiagnosticMessage(code: SegmentImageDiagnostic) {
  return messages[code];
}
