import { COMPOSITION_LIMITS } from "@/components/Compositor/constants";
import { isFiniteNumber } from "./isFiniteNumber";

export function readStrokePoints(value: unknown): number[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }
  const items: unknown[] = value;
  if (
    items.length < 4 ||
    items.length % 2 !== 0 ||
    items.length > COMPOSITION_LIMITS.strokePoints * 2 ||
    !items.every(isFiniteNumber)
  ) {
    return undefined;
  }
  return [...items];
}
