import type { CameraInput, ImageInput } from "@splayflo/models/contracts/types";
import { isClosedRecord } from "./isClosedRecord";
import { isLimit } from "./isLimit";
import { isPositiveInteger } from "./isPositiveInteger";
export function isImageInput(
  value: unknown
): value is ImageInput | CameraInput {
  if (
    !(
      isClosedRecord(value, [
        "datatype",
        "shape",
        "minCount",
        "maxCount",
        "hostMaxCount",
      ]) &&
      (value.datatype === "image" || value.datatype === "cameraPath")
    ) ||
    typeof value.minCount !== "number" ||
    !Number.isSafeInteger(value.minCount) ||
    value.minCount < 0 ||
    !isLimit(value.maxCount, isPositiveInteger) ||
    (value.hostMaxCount !== undefined &&
      !isLimit(value.hostMaxCount, isPositiveInteger))
  ) {
    return false;
  }
  if (value.datatype === "cameraPath" && value.minCount !== 1) {
    return false;
  }
  if (value.shape === "scalar") {
    return (
      value.maxCount.kind === "known" &&
      value.maxCount.value === 1 &&
      value.minCount <= 1
    );
  }
  return (
    value.datatype === "image" &&
    value.shape === "ordered-array" &&
    value.maxCount.kind !== "not-applicable" &&
    (value.maxCount.kind !== "known" || value.minCount <= value.maxCount.value)
  );
}
