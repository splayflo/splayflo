import type { ModelFileDecoder } from "@splayflo/models/contracts/types";
import { isClosedRecord } from "./isClosedRecord";

const isPathList = (value: unknown): value is readonly string[] =>
  Array.isArray(value) &&
  value.length > 0 &&
  value.every((path) => typeof path === "string" && path !== "");

/**
 * The `model-file` decoder's own members: the ordered `paths`, an optional
 * `override` read instead when a setting holds a value, and an optional
 * `noMatchPath`. `decoder.field` belongs to `single-image-url` alone.
 */
export function isModelFileDecoder(value: unknown): value is ModelFileDecoder {
  if (
    !(
      isClosedRecord(value, [
        "id",
        "version",
        "paths",
        "override",
        "noMatchPath",
      ]) &&
      value.id === "model-file" &&
      value.version === 1 &&
      isPathList(value.paths)
    )
  ) {
    return false;
  }
  if (
    value.noMatchPath !== undefined &&
    !(typeof value.noMatchPath === "string" && value.noMatchPath !== "")
  ) {
    return false;
  }
  const override = value.override;
  if (override === undefined) {
    return true;
  }
  return (
    isClosedRecord(override, ["setting", "equals", "paths"]) &&
    typeof override.setting === "string" &&
    override.setting !== "" &&
    (typeof override.equals === "boolean" ||
      typeof override.equals === "number" ||
      typeof override.equals === "string") &&
    isPathList(override.paths)
  );
}
