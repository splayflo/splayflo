import { IMAGE_ROLES } from "@splayflo/models/contracts/constants";
import type { OperationConstraints } from "@splayflo/models/contracts/types";
import { isClosedRecord } from "./isClosedRecord";
import { isImageConstraints } from "./isImageConstraints";
import { isLimit } from "./isLimit";
import { isPositiveInteger } from "./isPositiveInteger";
import { isVideoConstraints } from "./isVideoConstraints";
export function isOperationConstraints(
  value: unknown
): value is OperationConstraints {
  if (
    !(
      isClosedRecord(value, [
        ...IMAGE_ROLES,
        "sourceVideo",
        "referenceVideos",
        "cameraPath",
        "request",
        "seed",
      ]) && isClosedRecord(value.request, ["scope", "maxBytes"])
    ) ||
    value.request.scope !== "application" ||
    !isLimit(value.request.maxBytes, isPositiveInteger)
  ) {
    return false;
  }
  if (
    !IMAGE_ROLES.every(
      (role) => value[role] === undefined || isImageConstraints(value[role])
    )
  ) {
    return false;
  }
  if (
    (value.sourceVideo !== undefined &&
      !isVideoConstraints(value.sourceVideo)) ||
    (value.referenceVideos !== undefined &&
      !isVideoConstraints(value.referenceVideos))
  ) {
    return false;
  }
  if (value.seed !== undefined) {
    if (
      !(
        isClosedRecord(value.seed, ["providerRange", "applicationMinimum"]) &&
        isLimit(
          value.seed.providerRange,
          (range): range is { min?: number; max?: number } => {
            return (
              isClosedRecord(range, ["min", "max"]) &&
              Object.keys(range).length > 0 &&
              Object.values(range).every(
                (item) => typeof item === "number" && Number.isSafeInteger(item)
              ) &&
              (typeof range.min !== "number" ||
                typeof range.max !== "number" ||
                range.min <= range.max)
            );
          }
        ) &&
        isLimit(
          value.seed.applicationMinimum,
          (item): item is number =>
            typeof item === "number" && Number.isSafeInteger(item) && item >= 0
        )
      )
    ) {
      return false;
    }
  }
  if (value.cameraPath === undefined) {
    return true;
  }
  const camera = value.cameraPath;
  const keys = [
    "minKeyframes",
    "maxKeyframes",
    "minTime",
    "maxTime",
    "minElevation",
    "maxElevation",
    "exclusiveMinDistance",
    "maxAzimuthTurns",
    "durationsSeconds",
  ];
  if (
    !(
      isClosedRecord(camera, keys) &&
      isPositiveInteger(camera.minKeyframes) &&
      isPositiveInteger(camera.maxKeyframes)
    ) ||
    camera.minKeyframes > camera.maxKeyframes
  ) {
    return false;
  }
  for (const key of keys.filter((key) => key !== "durationsSeconds")) {
    if (typeof camera[key] !== "number" || !Number.isFinite(camera[key])) {
      return false;
    }
  }
  return (
    typeof camera.minTime === "number" &&
    typeof camera.maxTime === "number" &&
    camera.minTime >= 0 &&
    camera.minTime <= camera.maxTime &&
    camera.maxTime <= 1 &&
    typeof camera.minElevation === "number" &&
    typeof camera.maxElevation === "number" &&
    camera.minElevation <= camera.maxElevation &&
    typeof camera.exclusiveMinDistance === "number" &&
    camera.exclusiveMinDistance >= 0 &&
    typeof camera.maxAzimuthTurns === "number" &&
    camera.maxAzimuthTurns > 0 &&
    isLimit(
      camera.durationsSeconds,
      (items): items is readonly number[] =>
        Array.isArray(items) &&
        items.length > 0 &&
        new Set(items).size === items.length &&
        items.every(
          (item: unknown) =>
            typeof item === "number" && Number.isFinite(item) && item > 0
        )
    )
  );
}
