import type { CubicCurve } from "./types";

const NUMBER_PATTERN = /-?\d*\.?\d+/g;

/**
 * Parse the single-cubic path emitted by React Flow's getBezierPath
 * ("M{x},{y} C{x} {y} {x} {y} {x},{y}"). Returns null for any other shape.
 */
export function parseCubicPath(d: string): CubicCurve | null {
  const trimmed = d.trim();
  const commands = (trimmed.match(/[A-Za-z]/g) ?? []).join("");
  if (commands !== "MC") {
    return null;
  }
  const numbers = (trimmed.match(NUMBER_PATTERN) ?? []).map(Number);
  if (numbers.length !== 8) {
    return null;
  }
  const [p0x, p0y, c1x, c1y, c2x, c2y, p1x, p1y] = numbers;
  if (
    p0x === undefined ||
    p0y === undefined ||
    c1x === undefined ||
    c1y === undefined ||
    c2x === undefined ||
    c2y === undefined ||
    p1x === undefined ||
    p1y === undefined
  ) {
    return null;
  }
  return {
    p0: { x: p0x, y: p0y },
    c1: { x: c1x, y: c1y },
    c2: { x: c2x, y: c2y },
    p1: { x: p1x, y: p1y },
  };
}
