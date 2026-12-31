/**
 * Reduce quantization bands before lighting. The broad estimate can adjust
 * each sample by at most 1.5 grayscale levels. A final five-pixel window
 * softens the transition between those estimates.
 */
export function smoothDepthBands(
  samples: Float32Array,
  width: number,
  height: number,
  radius: number
): Float32Array {
  if (
    !(Number.isInteger(width) && Number.isInteger(height)) ||
    width < 0 ||
    height < 0 ||
    samples.length !== height * width
  ) {
    throw new RangeError("Invalid depth field size");
  }

  const field = samples.slice();
  if (field.length === 0) {
    return field;
  }

  // A line's prefix sums let us evaluate any interval after overwriting
  // its source. The only workspace is one line, independent of the radius.
  const totals = new Float64Array(Math.max(width, height) + 1);
  function averageLine(
    start: number,
    stride: number,
    count: number,
    reach: number
  ) {
    const first = field[start] ?? 0;
    const last = field[start + (count - 1) * stride] ?? 0;
    let running = 0;
    for (let i = 0; i < count; i++) {
      running += field[start + i * stride] ?? 0;
      totals[i + 1] = running;
    }

    const length = 2 * reach + 1;
    for (let i = 0; i < count; i++) {
      const left = i - reach;
      const right = left + length;
      const inside =
        (totals[Math.min(count, right)] ?? 0) -
        (totals[Math.max(0, left)] ?? 0);
      // Extend the edge samples for the part of the window outside the map.
      const padding =
        Math.max(0, -left) * first + Math.max(0, right - count) * last;
      field[start + i * stride] = (inside + padding) / length;
    }
  }

  function average(reach: number) {
    for (let y = 0; y < height; y++) {
      averageLine(y * width, 1, width, reach);
    }
    for (let x = 0; x < width; x++) {
      averageLine(x, width, height, reach);
    }
  }

  const reach = Math.round(radius);
  if (Number.isFinite(reach) && reach > 0) {
    average(reach);
    const limit = 1.5 / 255;
    for (let index = 0; index < samples.length; index++) {
      const original = samples[index] ?? 0;
      const delta = (field[index] ?? 0) - original;
      if (Math.abs(delta) > limit) {
        field[index] = original + Math.sign(delta) * limit;
      }
    }
  }
  average(2);
  return field;
}
