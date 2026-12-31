export type DepthMesh = { vertices: Float32Array; indices: Uint16Array };
/** Back-project a relative inverse-depth field into one coherent camera frame. */
export function buildDepthMesh(
  width: number,
  height: number,
  depth: Float32Array,
  step: number,
  alpha?: Uint8Array,
  bounds = { x: 0, y: 0, width, height }
): DepthMesh {
  if (width < 2 || height < 2 || depth.length !== width * height || step < 1) {
    throw new Error("Invalid mesh input");
  }
  if (
    ![bounds.x, bounds.y, bounds.width, bounds.height].every(
      Number.isSafeInteger
    ) ||
    bounds.x < 0 ||
    bounds.y < 0 ||
    bounds.width < 2 ||
    bounds.height < 2 ||
    bounds.x + bounds.width > width ||
    bounds.y + bounds.height > height
  ) {
    throw new Error("Invalid mesh bounds");
  }
  const columns = Math.ceil((bounds.width - 1) / step) + 1;
  const rows = Math.ceil((bounds.height - 1) / step) + 1;
  if (columns * rows > 65_535) {
    throw new Error("Mesh exceeds 16-bit index range");
  }
  const vertices = new Float32Array(columns * rows * 5);
  const visible = new Uint8Array(columns * rows);
  for (let row = 0; row < rows; row++) {
    const y = bounds.y + Math.min(bounds.height - 1, row * step);
    for (let column = 0; column < columns; column++) {
      const x = bounds.x + Math.min(bounds.width - 1, column * step);
      const index = row * columns + column;
      const d = depth[y * width + x];
      if (d === undefined || !Number.isFinite(d) || d < 0 || d > 1) {
        throw new Error("Invalid scalar depth");
      }
      const u = x / (width - 1),
        v = y / (height - 1),
        z = 1 / Math.max(0.02, 1 - d);
      vertices.set([(u * 2 - 1) * z, (1 - v * 2) * z, z, u, v], index * 5);
      visible[index] = alpha ? (alpha[y * width + x] ?? 0) : 255;
    }
  }
  const indices: number[] = [];
  for (let row = 0; row < rows - 1; row++) {
    for (let column = 0; column < columns - 1; column++) {
      const a = row * columns + column,
        b = a + 1,
        c = a + columns,
        d = c + 1;
      for (const triangle of [
        [a, c, b],
        [b, c, d],
      ]) {
        const first = triangle[0],
          second = triangle[1],
          third = triangle[2];
        if (
          first === undefined ||
          second === undefined ||
          third === undefined
        ) {
          continue;
        }
        if (
          !(
            (visible[first] ?? 0) ||
            (visible[second] ?? 0) ||
            (visible[third] ?? 0)
          )
        ) {
          continue;
        }
        indices.push(first, second, third);
      }
    }
  }
  return {
    vertices,
    indices: new Uint16Array(indices),
  };
}
