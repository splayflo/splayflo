import type { CompositionPoint } from "@/components/Compositor/types";
import { isFiniteNumber } from "./isFiniteNumber";
import { isRecord } from "./isRecord";

export function readPoint(value: unknown): CompositionPoint | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const { x, y } = value;
  return isFiniteNumber(x) && isFiniteNumber(y) ? { x, y } : undefined;
}
