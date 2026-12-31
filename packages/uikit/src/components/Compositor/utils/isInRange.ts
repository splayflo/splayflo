import { isFiniteNumber } from "./isFiniteNumber";

export function isInRange(
  value: unknown,
  min: number,
  max: number
): value is number {
  return isFiniteNumber(value) && value >= min && value <= max;
}
