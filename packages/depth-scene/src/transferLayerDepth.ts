/** Transfer visible depth into a separate plate without borrowing another plate's geometry. */
export function transferLayerDepth(
  sourceDepth: Float32Array,
  support: Uint8Array,
  width: number,
  height: number,
  near: number,
  far: number
): Float32Array {
  const size = width * height;
  if (
    !(Number.isSafeInteger(width) && Number.isSafeInteger(height)) ||
    width < 2 ||
    height < 2 ||
    sourceDepth.length !== size ||
    support.length !== size ||
    !Number.isFinite(near) ||
    !Number.isFinite(far) ||
    near < 0 ||
    far > 1 ||
    near >= far
  ) {
    throw new Error("Invalid registered layer depth input");
  }
  const queue = new Uint32Array(size);
  const visited = new Uint8Array(size);
  let depth = new Float32Array(size);
  const samples: number[] = [];
  let tail = 0;
  for (let i = 0; i < size; i++) {
    if (!support[i]) {
      continue;
    }
    const value = sourceDepth[i];
    if (
      value === undefined ||
      !Number.isFinite(value) ||
      value < 0 ||
      value > 1
    ) {
      throw new Error("Invalid supported depth sample");
    }
    depth[i] = value;
    visited[i] = 1;
    queue[tail++] = i;
    samples.push(value);
  }
  if (!tail) {
    throw new Error("Layer has no visible depth support");
  }
  samples.sort((a, b) => a - b);
  const low = samples[Math.floor((samples.length - 1) * 0.02)] ?? 0;
  const high = samples[Math.floor((samples.length - 1) * 0.98)] ?? 1;
  for (let head = 0; head < tail; head++) {
    const index = queue[head] ?? 0;
    const x = index % width;
    for (const next of [
      x > 0 ? index - 1 : -1,
      x + 1 < width ? index + 1 : -1,
      index >= width ? index - width : -1,
      index + width < size ? index + width : -1,
    ]) {
      if (next < 0 || visited[next]) {
        continue;
      }
      visited[next] = 1;
      depth[next] = depth[index] ?? 0;
      queue[tail++] = next;
    }
  }
  // The old depth contains pixel-scale uncertainty. Smooth geometry, never the plate's alpha/RGB.
  for (let pass = 0; pass < 3; pass++) {
    const smoothed = new Float32Array(size);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        let total = 0;
        let count = 0;
        for (let dy = -2; dy <= 2; dy++) {
          for (let dx = -2; dx <= 2; dx++) {
            const px = x + dx;
            const py = y + dy;
            if (px >= 0 && px < width && py >= 0 && py < height) {
              total += depth[py * width + px] ?? 0;
              count++;
            }
          }
        }
        smoothed[y * width + x] = total / count;
      }
    }
    depth = smoothed;
  }
  for (let i = 0; i < size; i++) {
    const fraction =
      high > low
        ? Math.max(0, Math.min(1, ((depth[i] ?? low) - low) / (high - low)))
        : 0.5;
    depth[i] = near + fraction * (far - near);
  }
  return depth;
}
