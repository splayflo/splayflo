import { expect, test } from "bun:test";
import {
  DEFAULT_SWATCH_COUNT,
  MAX_SWATCH_COUNT,
  MIN_SWATCH_COUNT,
} from "./constants";
import { readSwatchCount } from "./readSwatchCount";

test("defaults missing or malformed saved values and clamps whole counts", () => {
  expect(readSwatchCount(undefined)).toBe(DEFAULT_SWATCH_COUNT);
  expect(readSwatchCount(Number.NaN)).toBe(DEFAULT_SWATCH_COUNT);
  expect(readSwatchCount(2.5)).toBe(DEFAULT_SWATCH_COUNT);
  expect(readSwatchCount(-1)).toBe(MIN_SWATCH_COUNT);
  expect(readSwatchCount(MAX_SWATCH_COUNT + 1)).toBe(MAX_SWATCH_COUNT);
  expect(readSwatchCount(3)).toBe(3);
});
