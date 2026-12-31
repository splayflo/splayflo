/** Extend measured object depth under transparent mesh support without filling RGB/alpha openings. */
export function extendForegroundDepth(
  mask: Uint8Array,
  depth: Float32Array,
  width: number,
  height: number,
  radius: number
): Float32Array {
  const count = width * height;
  if (
    !(Number.isSafeInteger(width) && Number.isSafeInteger(height)) ||
    width < 1 ||
    height < 1 ||
    mask.length !== count ||
    depth.length !== count ||
    !Number.isSafeInteger(radius) ||
    radius < 0 ||
    radius > 65_534 ||
    depth.some((value) => !Number.isFinite(value) || value < 0 || value > 1)
  ) {
    throw new Error("Invalid foreground depth support");
  }
  const result = new Float32Array(depth),
    distance = new Uint16Array(count),
    queue = new Uint32Array(count);
  distance.fill(65_535);
  let head = 0,
    tail = 0;
  for (let i = 0; i < count; i++) {
    if (mask[i]) {
      distance[i] = 0;
      queue[tail++] = i;
    }
  }
  while (head < tail) {
    const index = queue[head++] ?? 0,
      d = distance[index] ?? 65_535;
    if (d >= radius) {
      continue;
    }
    const x = index % width,
      y = Math.floor(index / width);
    for (const neighbor of [
      x > 0 ? index - 1 : -1,
      x + 1 < width ? index + 1 : -1,
      y > 0 ? index - width : -1,
      y + 1 < height ? index + width : -1,
    ]) {
      if (neighbor < 0 || (distance[neighbor] ?? 0) <= d + 1) {
        continue;
      }
      distance[neighbor] = d + 1;
      result[neighbor] = result[index] ?? 0;
      queue[tail++] = neighbor;
    }
  }
  return result;
}
