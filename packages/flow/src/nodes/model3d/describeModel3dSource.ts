import { toMediaRef } from "@/assets/toMediaRef";
import type { Model3dSource } from "./types";

/** What the Picture wire carries: one picture, nothing yet, or something that is not one picture. */
export function describeModel3dSource(payload: unknown): Model3dSource {
  if (payload === undefined || payload === null) {
    return { kind: "empty" };
  }
  if (Array.isArray(payload) && payload.length === 0) {
    return { kind: "empty" };
  }
  const ref = toMediaRef(payload);
  return ref?.kind === "image"
    ? { kind: "picture", image: ref }
    : { kind: "collection" };
}
