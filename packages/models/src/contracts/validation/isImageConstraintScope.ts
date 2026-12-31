import type { ImageConstraintScope } from "@splayflo/models/contracts/types";
import { isClosedRecord } from "./isClosedRecord";
import { isLimit } from "./isLimit";
import { isPositiveInteger } from "./isPositiveInteger";
import { isStringSet } from "./isStringSet";
export function isImageConstraintScope(
  value: unknown
): value is ImageConstraintScope {
  if (
    !isClosedRecord(value, [
      "mimeTypes",
      "maxBytes",
      "maxPixels",
      "rawDimensions",
      "alpha",
      "maxOutputDurationSeconds",
    ]) ||
    (value.maxOutputDurationSeconds !== undefined &&
      !isLimit(value.maxOutputDurationSeconds, isPositiveInteger))
  ) {
    return false;
  }
  if (
    value.mimeTypes !== undefined &&
    !isLimit(
      value.mimeTypes,
      (items): items is readonly string[] =>
        isStringSet(items) &&
        items.length > 0 &&
        items.every((mime) => /^image\/[a-z0-9.+-]+$/.test(mime))
    )
  ) {
    return false;
  }
  if (
    (value.maxBytes !== undefined &&
      !isLimit(value.maxBytes, isPositiveInteger)) ||
    (value.maxPixels !== undefined &&
      !isLimit(value.maxPixels, isPositiveInteger))
  ) {
    return false;
  }
  if (
    value.rawDimensions !== undefined &&
    !isLimit(
      value.rawDimensions,
      (
        dimensions
      ): dimensions is {
        minWidth?: number;
        maxWidth?: number;
        minHeight?: number;
        maxHeight?: number;
      } => {
        if (
          !isClosedRecord(dimensions, [
            "minWidth",
            "maxWidth",
            "minHeight",
            "maxHeight",
          ]) ||
          Object.keys(dimensions).length === 0 ||
          !Object.values(dimensions).every(isPositiveInteger)
        ) {
          return false;
        }
        return [
          [dimensions.minWidth, dimensions.maxWidth],
          [dimensions.minHeight, dimensions.maxHeight],
        ].every(
          ([min, max]) =>
            typeof min !== "number" || typeof max !== "number" || min <= max
        );
      }
    )
  ) {
    return false;
  }
  return (
    value.alpha === undefined ||
    value.alpha === "allowed" ||
    value.alpha === "forbidden" ||
    value.alpha === "unknown"
  );
}
