import type { PairMode } from "./types";

export function readPairMode(value: unknown): PairMode {
  return value === "loop" || value === "each" ? value : "adjacent";
}
