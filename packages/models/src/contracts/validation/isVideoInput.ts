import type { VideoInput } from "@splayflo/models/contracts/types";
import { isClosedRecord } from "./isClosedRecord";

/** The one video input shape: a required scalar, exactly one clip. */
export function isVideoInput(value: unknown): value is VideoInput {
  return (
    isClosedRecord(value, ["datatype", "shape", "minCount", "maxCount"]) &&
    value.datatype === "video" &&
    value.shape === "scalar" &&
    value.minCount === 1 &&
    isClosedRecord(value.maxCount, ["kind", "value"]) &&
    value.maxCount.kind === "known" &&
    value.maxCount.value === 1
  );
}
