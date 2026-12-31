export type PreparedPixelLayer = {
  pixels: Uint8ClampedArray;
  depth: Float32Array;
  step: number;
  maskTriangles: boolean;
  surfaceId?: string;
};

/** Source pixels shared by overlapping masks must be drawn on one surface. */
export function mergePreparedLayers(
  layers: PreparedPixelLayer[]
): PreparedPixelLayer[] {
  const groups: number[][] = [];
  for (const [index, layer] of layers.entries()) {
    const overlapping = groups.filter((group) =>
      group.some((member) => {
        const other = layers[member];
        return (
          other?.surfaceId === layer.surfaceId &&
          other?.pixels.some(
            (value, i) => i % 4 === 3 && value > 0 && (layer.pixels[i] ?? 0) > 0
          )
        );
      })
    );
    const merged = [index, ...overlapping.flat()];
    for (const group of overlapping) {
      groups.splice(groups.indexOf(group), 1);
    }
    groups.push(merged.sort((a, b) => a - b));
  }
  return groups
    .sort((a, b) => (a[0] ?? 0) - (b[0] ?? 0))
    .flatMap((group) => {
      const first = layers[group[0] ?? -1];
      if (!first) {
        return [];
      }
      const pixels = new Uint8ClampedArray(first.pixels.length),
        depth = new Float32Array(first.depth);
      for (const index of group) {
        const layer = layers[index];
        if (!layer) {
          continue;
        }
        for (let i = 0; i < depth.length; i++) {
          const alpha = layer.pixels[i * 4 + 3] ?? 0,
            old = pixels[i * 4 + 3] ?? 0;
          if (!alpha) {
            continue;
          }
          if (alpha > old) {
            pixels.set(layer.pixels.subarray(i * 4, i * 4 + 4), i * 4);
          }
          depth[i] = old
            ? Math.min(depth[i] ?? 1, layer.depth[i] ?? 1)
            : (layer.depth[i] ?? 1);
        }
      }
      return [{ ...first, pixels, depth }];
    });
}
