import { toMediaRef } from "@/assets/toMediaRef";
import type { ModelRef } from "./types";

/** The model ref a value holds, or null for anything else. */
export function toModelRef(value: unknown): ModelRef | null {
  const ref = toMediaRef(value);
  return ref?.kind === "model" ? ref : null;
}
