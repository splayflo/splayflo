import { isWireRecord } from "./isWireRecord";
import type { ModelFileDecoderWire } from "./operationSubmission";

const isPathList = (value: unknown): value is readonly string[] =>
  Array.isArray(value) &&
  value.length > 0 &&
  value.every((path) => typeof path === "string" && path !== "");

/** The `model-file` decoder as an accepted provenance carries it, closed to its own members. */
export function isModelFileDecoderWire(
  value: unknown
): value is ModelFileDecoderWire {
  if (
    !(
      isWireRecord(value, [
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
  return (
    override === undefined ||
    (isWireRecord(override, ["setting", "equals", "paths"]) &&
      typeof override.setting === "string" &&
      override.setting !== "" &&
      (typeof override.equals === "boolean" ||
        typeof override.equals === "number" ||
        typeof override.equals === "string") &&
      isPathList(override.paths))
  );
}
