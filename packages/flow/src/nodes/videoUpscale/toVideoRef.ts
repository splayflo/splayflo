import { toMediaRef } from "@/assets/toMediaRef";
import type { VideoMediaRef } from "./types";

/** A video media ref, or null for anything else. */
export function toVideoRef(value: unknown): VideoMediaRef | null {
  const ref = toMediaRef(value);
  return ref?.kind === "video" ? ref : null;
}
