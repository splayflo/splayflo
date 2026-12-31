import type { FbxPolygons } from "./readFbxPolygons";

/**
 * The sides of an FBX Geometry's polygons as line segments (x, y, z of each
 * end, end after end), in the file's own coordinates: each corner to the
 * next, the last back to the first, each side once. A corner that names no
 * point throws.
 */
export function fbxPolygonEdges({
  vertices,
  indices,
}: FbxPolygons): Float32Array {
  const points = vertices.length / 3;
  const corner = (stored: number) => (stored < 0 ? -stored - 1 : stored);
  const drawn = new Set<number>();
  const lines: number[] = [];
  const side = (a: number, b: number) => {
    if (a >= points || b >= points || a < 0 || b < 0) {
      throw new Error("An FBX polygon names a point the file does not have");
    }
    if (a === b) {
      return;
    }
    const key = a < b ? a * points + b : b * points + a;
    if (drawn.has(key)) {
      return;
    }
    drawn.add(key);
    lines.push(
      vertices[a * 3] ?? 0,
      vertices[a * 3 + 1] ?? 0,
      vertices[a * 3 + 2] ?? 0,
      vertices[b * 3] ?? 0,
      vertices[b * 3 + 1] ?? 0,
      vertices[b * 3 + 2] ?? 0
    );
  };
  let first = 0;
  for (let index = 0; index < indices.length; index += 1) {
    const stored = indices[index] ?? 0;
    const closes = stored < 0;
    const next = closes ? (indices[first] ?? 0) : (indices[index + 1] ?? 0);
    side(corner(stored), corner(next));
    if (closes) {
      first = index + 1;
    }
  }
  return Float32Array.from(lines);
}
