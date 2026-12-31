import { MOCK_HEAVY_TRIANGLES, MOCK_HEAVY_VERTICES } from "./constants";
import type { MockMesh } from "./writeMockGlb";

const COLUMNS = 434;
const ROWS = 649;

/**
 * A large mesh (281,666 vertices, 563,384 triangles), so the
 * View render's cost can be measured on a file of that size: a wrapped grid on
 * a rounded box, with the triangles the grid lacks added as a fan on its first
 * row. Colors per vertex, no material. Written on the spot; never stored.
 */
export function buildMockHeavyMesh(): MockMesh {
  const positions = new Float32Array(MOCK_HEAVY_VERTICES * 3);
  const colors = new Uint8Array(MOCK_HEAVY_VERTICES * 4);
  for (let row = 0; row < ROWS; row += 1) {
    const v = row / (ROWS - 1);
    const polar = v * Math.PI;
    for (let column = 0; column < COLUMNS; column += 1) {
      const azimuth = (column / COLUMNS) * Math.PI * 2;
      const at = row * COLUMNS + column;
      // A superellipsoid, long on X, so it reads as a body rather than a ball.
      const sx = Math.sign(Math.sin(polar) * Math.cos(azimuth));
      const sy = Math.sign(Math.cos(polar));
      const sz = Math.sign(Math.sin(polar) * Math.sin(azimuth));
      const e = 0.35;
      positions[at * 3] =
        0.5 * sx * Math.abs(Math.sin(polar) * Math.cos(azimuth)) ** e;
      positions[at * 3 + 1] = 0.18 * sy * Math.abs(Math.cos(polar)) ** e;
      positions[at * 3 + 2] =
        0.22 * sz * Math.abs(Math.sin(polar) * Math.sin(azimuth)) ** e;
      colors[at * 4] = 60 + Math.round(120 * v);
      colors[at * 4 + 1] = 80 + Math.round(80 * Math.cos(azimuth) ** 2);
      colors[at * 4 + 2] = 150;
      colors[at * 4 + 3] = 255;
    }
  }
  const indices = new Uint32Array(MOCK_HEAVY_TRIANGLES * 3);
  let next = 0;
  for (let row = 0; row < ROWS - 1; row += 1) {
    for (let column = 0; column < COLUMNS; column += 1) {
      const a = row * COLUMNS + column;
      const b = row * COLUMNS + ((column + 1) % COLUMNS);
      const c = a + COLUMNS;
      const d = b + COLUMNS;
      indices.set([a, c, b, b, c, d], next);
      next += 6;
    }
  }
  // The grid has 562,464 triangles; the car has 920 more.
  for (let i = 1; next < indices.length; i += 1) {
    indices.set([0, i, i + 1], next);
    next += 3;
  }
  return { positions, colors, indices };
}
