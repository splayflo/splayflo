import type {
  DepthLightField,
  DepthLightSettings,
} from "@/components/NodeUI/presets/DepthLight/DepthLight.types";

/** Columns of the coarse grid the depth is read on. */
const GRID_COLUMNS = 48;
/** Where in the frame the light may go, 0–1 from the top. */
const BAND_TOP = 0.08;
const BAND_BOTTOM = 0.55;
/** How far, in grid cells, a nearer object may stand beside a far cell. */
const REACH = 3;
/** Below this much depth difference there is nothing to hide the light behind. */
const MIN_CONTRAST = 0.1;
/** Where a corridor's far end may sit, 0–1 across and down the frame. */
const END_LEFT = 0.2;
const END_RIGHT = 0.8;
const END_TOP = 0.15;
const END_BOTTOM = 0.75;
/** How close to the farthest depth in view a corridor's end must be. */
const END_SLACK = 0.05;
/** How far to each side of the end, as a share of the width, a wall may stand. */
const WALL_REACH = 0.3;
/** How much nearer than the end both walls must be. */
const WALL_CONTRAST = 0.25;
/** How far the floor below the end may rise again on its way to the camera. */
const FLOOR_RISE = 0.1;

export type AutoLightSettings = Pick<
  DepthLightSettings,
  | "light"
  | "aim"
  | "lightDepth"
  | "range"
  | "cone"
  | "intensity"
  | "ambient"
  | "fog"
  | "thickness"
>;

/**
 * A backlight read from the picture's depth (0 near, 1 far), aimed at the
 * near ground. In a corridor (the farthest depth in view sits mid-frame with
 * nearer walls on both sides: a nave, a pier, a street, a bridge) the light
 * sits at the far end, so everything along the way cuts its shafts toward the
 * camera. Otherwise it goes deep into the farthest open area of the upper
 * frame, hidden behind the nearest object beside it, so that object cuts its
 * shafts. Ambient follows the picture's brightness so a dark picture stays
 * readable. The other values are the ones tuned on the foggy forest, with a
 * dimmer light and thicker fog at a corridor's end, tuned on the cathedral,
 * pier and bridge.
 */
export function autoLightSettings(
  field: DepthLightField,
  luminance: number
): AutoLightSettings {
  const { values, width, height } = field;
  if (values.length !== width * height) {
    throw new Error("Depth values do not match the given size.");
  }
  const columns = Math.min(GRID_COLUMNS, width);
  const rows = Math.max(
    1,
    Math.min(height, Math.round((columns * height) / width))
  );
  const grid = new Float32Array(columns * rows);
  for (let row = 0; row < rows; row++) {
    const y0 = Math.floor((row * height) / rows);
    const y1 = Math.max(y0 + 1, Math.floor(((row + 1) * height) / rows));
    for (let column = 0; column < columns; column++) {
      const x0 = Math.floor((column * width) / columns);
      const x1 = Math.max(x0 + 1, Math.floor(((column + 1) * width) / columns));
      let sum = 0;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          sum += values[y * width + x] ?? 0;
        }
      }
      grid[row * columns + column] = sum / ((y1 - y0) * (x1 - x0));
    }
  }
  const at = (column: number, row: number) => grid[row * columns + column] ?? 0;
  const center = (index: number, count: number) => (index + 0.5) / count;
  const ambient = Math.min(1, Math.max(0.3, 0.2 / Math.max(luminance, 0.05)));

  const end = corridorEnd(grid, columns, rows);
  if (end) {
    return {
      light: { x: center(end.column, columns), y: center(end.row, rows) },
      aim: { x: 0.5, y: 0.95 },
      lightDepth: Math.max(0, end.depth - 0.15),
      range: 12,
      cone: 100,
      intensity: 0.5,
      ambient,
      fog: 0.25,
      thickness: 0.3,
    };
  }

  let best = { score: -1, column: 0, row: 0, near: { column: 0, row: 0 } };
  let farthest = { depth: -1, column: 0, row: 0 };
  for (let row = 0; row < rows; row++) {
    const y = center(row, rows);
    if (y < BAND_TOP || y > BAND_BOTTOM) {
      continue;
    }
    for (let column = 0; column < columns; column++) {
      const depth = at(column, row);
      const offCenter = Math.abs(center(column, columns) - 0.5) * 1e-3;
      if (depth - offCenter > farthest.depth) {
        farthest = { depth: depth - offCenter, column, row };
      }
      let near = { depth, column, row };
      for (let dy = -REACH; dy <= REACH; dy++) {
        for (let dx = -REACH; dx <= REACH; dx++) {
          const c = column + dx;
          const r = row + dy;
          if (c < 0 || r < 0 || c >= columns || r >= rows) {
            continue;
          }
          if (at(c, r) < near.depth) {
            near = { depth: at(c, r), column: c, row: r };
          }
        }
      }
      const contrast = depth - near.depth;
      const score = contrast < MIN_CONTRAST ? -1 : depth * contrast - offCenter;
      if (score > best.score) {
        best = {
          score,
          column,
          row,
          near: { column: near.column, row: near.row },
        };
      }
    }
  }

  const hidden = best.score >= 0;
  const far = hidden ? at(best.column, best.row) : farthest.depth;
  const contrast = hidden ? far - at(best.near.column, best.near.row) : 0;
  return {
    // Across, behind the hiding object; up and down, at the far area's height,
    // which keeps the light inside the band.
    light: hidden
      ? { x: center(best.near.column, columns), y: center(best.row, rows) }
      : { x: center(farthest.column, columns), y: center(farthest.row, rows) },
    aim: { x: 0.5, y: 0.95 },
    // Just in front of the far area, well behind the object that hides it.
    lightDepth: Math.min(1, Math.max(0, far - 0.05 * contrast)),
    range: 12,
    cone: 100,
    intensity: 1,
    ambient,
    fog: 0.15,
    thickness: 0.3,
  };
}

/**
 * The far end of a corridor on the grid, or null: the farthest cell in the
 * middle of the frame that is within `END_SLACK` of the farthest depth in
 * view, has a wall (a cell `WALL_CONTRAST` nearer) within `WALL_REACH` on
 * each side of it in its row, and a floor below it that comes steadily
 * nearer down to the bottom of the frame. Among several, the one nearest
 * the middle.
 */
function corridorEnd(grid: Float32Array, columns: number, rows: number) {
  const at = (column: number, row: number) => grid[row * columns + column] ?? 0;
  const center = (index: number, count: number) => (index + 0.5) / count;
  const farthest = grid.reduce((most, depth) => Math.max(most, depth), 0);
  const reach = Math.max(1, Math.round(WALL_REACH * columns));
  let best: { column: number; row: number; depth: number } | null = null;
  let bestScore = Number.NEGATIVE_INFINITY;
  for (let row = 0; row < rows; row++) {
    const y = center(row, rows);
    if (y < END_TOP || y > END_BOTTOM) {
      continue;
    }
    for (let column = 0; column < columns; column++) {
      const x = center(column, columns);
      const depth = at(column, row);
      if (x < END_LEFT || x > END_RIGHT || depth < farthest - END_SLACK) {
        continue;
      }
      let left = Number.POSITIVE_INFINITY;
      let right = Number.POSITIVE_INFINITY;
      for (let step = 1; step <= reach; step++) {
        if (column - step >= 0) {
          left = Math.min(left, at(column - step, row));
        }
        if (column + step < columns) {
          right = Math.min(right, at(column + step, row));
        }
      }
      if (depth - Math.max(left, right) < WALL_CONTRAST) {
        continue;
      }
      let floor = depth;
      let steady = true;
      for (let below = row + 1; below < rows && steady; below++) {
        steady = at(column, below) <= floor + FLOOR_RISE;
        floor = Math.min(floor, at(column, below));
      }
      if (!steady || depth - floor < WALL_CONTRAST) {
        continue;
      }
      const score = depth - Math.abs(x - 0.5) * 1e-3;
      if (score > bestScore) {
        bestScore = score;
        best = { column, row, depth };
      }
    }
  }
  return best;
}
