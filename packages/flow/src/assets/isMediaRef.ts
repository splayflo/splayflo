import { isRecord } from "@/utils/isRecord";
import type { MediaRef } from "./types";

function hasBaseFields(value: Record<string, unknown>): boolean {
  return (
    typeof value.assetId === "string" &&
    typeof value.mime === "string" &&
    typeof value.size === "number" &&
    typeof value.name === "string"
  );
}

function hasDimensions(value: Record<string, unknown>): boolean {
  return typeof value.width === "number" && typeof value.height === "number";
}

export function isMediaRef(value: unknown): value is MediaRef {
  if (!(isRecord(value) && hasBaseFields(value))) {
    return false;
  }
  if (value.kind === "image") {
    return hasDimensions(value);
  }
  if (value.kind === "audio") {
    return typeof value.durationMs === "number";
  }
  if (value.kind === "video") {
    return hasDimensions(value) && typeof value.durationMs === "number";
  }
  return value.kind === "model";
}
