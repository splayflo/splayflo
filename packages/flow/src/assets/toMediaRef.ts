import { isRecord } from "@/utils/isRecord";
import { isMediaRef } from "./isMediaRef";
import type { MediaRef } from "./types";

/** Normalizes tagged refs and legacy untagged image refs from canvas snapshots. */
export function toMediaRef(value: unknown): MediaRef | undefined {
  if (isMediaRef(value)) {
    if (value.kind === "model") {
      const { assetId, mime, size, name } = value;
      return { kind: "model", assetId, mime, size, name };
    }
    return value;
  }
  if (!isRecord(value) || value.kind !== undefined) {
    return undefined;
  }
  const candidate = { ...value, kind: "image" };
  return isMediaRef(candidate) ? candidate : undefined;
}
