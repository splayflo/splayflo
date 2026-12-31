import { describe, expect, test } from "bun:test";
import {
  DEFAULT_SWATCH_COUNT,
  MAX_SWATCH_COUNT,
  MIN_SWATCH_COUNT,
} from "./constants";
import { extractPalette } from "./extractPalette";

describe("extractPalette", () => {
  test("ranks colors by visible coverage and averages nearby colors in a bucket", () => {
    const pixels = Uint8ClampedArray.from([
      240, 16, 0, 255, 248, 24, 8, 255, 0, 255, 0, 255, 0, 255, 0, 64, 0, 255,
      0, 64, 0, 0, 255, 255, 0, 0, 255, 200, 255, 255, 255, 0,
    ]);

    expect(extractPalette(pixels, 2)).toEqual(["#F41404", "#0000FF"]);
    expect(extractPalette(pixels, 3)).toEqual([
      "#F41404",
      "#0000FF",
      "#00FF00",
    ]);
  });

  test("weights translucent pixels less when averaging a swatch", () => {
    expect(
      extractPalette(Uint8Array.from([0, 0, 0, 255, 12, 8, 4, 85]))
    ).toEqual(["#030201"]);
  });

  test("keeps the order of tied colors when pixel order changes", () => {
    const one = Uint8Array.from([255, 0, 0, 255, 0, 0, 255, 255]);
    const two = Uint8Array.from([0, 0, 255, 255, 255, 0, 0, 255]);

    expect(extractPalette(one)).toEqual(["#0000FF", "#FF0000"]);
    expect(extractPalette(two)).toEqual(extractPalette(one));
  });

  test("keeps an accent ahead of several more common, similar colors", () => {
    const darkColors = [
      [16, 16, 16, 255],
      [0, 16, 16, 255],
      [32, 16, 16, 255],
      [16, 0, 16, 255],
    ];
    const pixels = Uint8Array.from([
      ...darkColors.flatMap((rgba, index) =>
        Array.from({ length: 10 - index }, () => rgba).flat()
      ),
      251,
      60,
      48,
      255,
    ]);

    expect(extractPalette(pixels, 2)).toEqual(["#101010", "#FB3C30"]);
    expect(extractPalette(pixels, 3)).toEqual([
      "#101010",
      "#FB3C30",
      "#001010",
    ]);
  });

  test("returns at most the requested number of distinct colors", () => {
    const rows = Array.from({ length: 10 }, (_, index) => [
      index * 16,
      16,
      0,
      255,
    ]);
    const pixels = Uint8Array.from(rows.flat());
    const defaultPalette = extractPalette(pixels);

    expect(defaultPalette).toHaveLength(DEFAULT_SWATCH_COUNT);
    expect(extractPalette(pixels, MAX_SWATCH_COUNT)).toHaveLength(
      MAX_SWATCH_COUNT
    );
    expect(extractPalette(pixels, MIN_SWATCH_COUNT)).toEqual(
      defaultPalette.slice(0, 1)
    );
    expect(new Set(defaultPalette).size).toBe(defaultPalette.length);
    expect(extractPalette(Uint8Array.from(rows.slice(0, 1).flat()))).toEqual([
      "#001000",
    ]);
  });

  test("does not invent swatches from empty, transparent or incomplete pixels", () => {
    expect(extractPalette(new Uint8Array())).toEqual([]);
    expect(
      extractPalette(Uint8Array.from([255, 0, 128, 0, 68, 34, 17]))
    ).toEqual([]);
  });
});
