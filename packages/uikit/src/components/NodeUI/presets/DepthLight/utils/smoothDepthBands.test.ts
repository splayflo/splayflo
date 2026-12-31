import { expect, test } from "bun:test";
import { smoothDepthBands } from "./smoothDepthBands";
import { smoothedDepthField } from "./smoothedDepthField";

// Direct square neighborhoods give a reference independent of the line sums.
function reference(input: Float32Array, width: number, radius: number) {
  const height = input.length / width;
  function square(data: Float32Array, index: number, r: number) {
    let sum = 0;
    for (let y = -r; y <= r; y++) {
      const row = Math.min(
        height - 1,
        Math.max(0, Math.floor(index / width) + y)
      );
      for (let x = -r; x <= r; x++) {
        const col = Math.min(width - 1, Math.max(0, (index % width) + x));
        sum += data[row * width + col] ?? 0;
      }
    }
    return sum / (2 * r + 1) ** 2;
  }
  const estimate = input.map((sample, index) => {
    const mean = square(input, index, Math.round(radius));
    return Math.max(sample - 1.5 / 255, Math.min(sample + 1.5 / 255, mean));
  });
  return estimate.map((_, index) => square(estimate, index, 2));
}

test("a depth window preserves the map and repeats boundary samples in both directions", () => {
  for (const [width, height] of [
    [1, 1],
    [1, 8],
    [6, 1],
    [3, 5],
    [9, 4],
  ] satisfies [number, number][]) {
    const samples = Float32Array.from({ length: width * height }, (_, i) =>
      i % 4 === 3 ? 0.75 : (i % 5) / 255
    );
    const copy = samples.slice();
    for (const reach of [0, 0.5, 1.25, 2.5, 8]) {
      const expected = reference(copy, width, reach);
      const output = smoothDepthBands(samples, width, height, reach);
      expect(output).not.toBe(samples);
      expect(output.length).toBe(copy.length);
      for (const [i, value] of expected.entries()) {
        expect(output[i]).toBeCloseTo(value, 6);
      }
    }
    expect(samples).toEqual(copy);
  }
});

test("Depth Light turns a staircase into a slope and keeps the foreground edge", () => {
  const width = 128;
  const height = 3;
  const values = Float32Array.from({ length: width * height }, (_, i) => {
    const x = i % width;
    return x < 96 ? Math.floor(x / 8) / 255 : 0.9;
  });
  const result = smoothedDepthField({ values, width, height }, 7.5);
  expect([result.width, result.height]).toEqual([width, height]);
  const expected = reference(values, width, 9.6);
  for (let i = 20; i < 75; i++) {
    expect(result.values[i]).toBeGreaterThan(result.values[i - 1] ?? 1);
    expect(result.values[i]).toBeCloseTo(expected[i] ?? -1, 6);
  }
  expect(result.values[93]).toBeLessThan(0.06);
  expect(result.values[98]).toBeGreaterThan(0.89);
});

test("empty fields have no samples and invalid field sizes fail before filtering", () => {
  expect(smoothDepthBands(new Float32Array(), 0, 0, 1).length).toBe(0);
  for (const [width, height] of [
    [2, 3],
    [-2, -2],
    [0.5, 8],
  ] satisfies [number, number][]) {
    expect(() =>
      smoothDepthBands(new Float32Array(4), width, height, 1)
    ).toThrow("size");
  }
});
