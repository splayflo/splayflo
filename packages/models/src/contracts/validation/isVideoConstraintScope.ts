import type { VideoConstraintScope } from "@splayflo/models/contracts/types";
import { isClosedRecord } from "./isClosedRecord";
import { isLimit } from "./isLimit";
import { isPositiveInteger } from "./isPositiveInteger";
import { isStringSet } from "./isStringSet";

/** Published video limits may bound MIME type, file size, and clip duration. */
export function isVideoConstraintScope(
  value: unknown
): value is VideoConstraintScope {
  if (
    !isClosedRecord(value, [
      "mimeTypes",
      "maxBytes",
      "maxDurationMs",
      "higherResolutionTargets",
    ])
  ) {
    return false;
  }
  const targets = value.higherResolutionTargets;
  return (
    (targets === undefined ||
      (typeof targets === "object" &&
        targets !== null &&
        isClosedRecord(targets, Object.keys(targets)) &&
        Object.keys(targets).length > 0 &&
        Object.values(targets).every(isPositiveInteger))) &&
    (value.mimeTypes === undefined ||
      isLimit(
        value.mimeTypes,
        (items): items is readonly string[] =>
          isStringSet(items) &&
          items.length > 0 &&
          items.every((mime) => /^video\/[a-z0-9.+-]+$/.test(mime))
      )) &&
    (value.maxDurationMs === undefined ||
      isLimit(value.maxDurationMs, isPositiveInteger)) &&
    (value.maxBytes === undefined || isLimit(value.maxBytes, isPositiveInteger))
  );
}
