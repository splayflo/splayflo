import {
  type Box3,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  LineBasicMaterial,
  LineSegments,
} from "three";
import { MODEL_FLOOR } from "./constants";

/** The floor's colors as CSS colors three can read (`#rrggbb`). */
export type ModelFloorPalette = { grid: string; x: string; z: string };

export type ModelFloor = { group: Group; dispose: () => void };

type Line = readonly [x1: number, z1: number, x2: number, z2: number];

/** Solid within `solidRadius` of the center, then easing out to nothing at `extent`. */
function fade(distance: number, strength: number): number {
  const { solidRadius, extent } = MODEL_FLOOR;
  if (distance <= solidRadius) {
    return strength;
  }
  if (distance >= extent) {
    return 0;
  }
  const t = (distance - solidRadius) / (extent - solidRadius);
  return strength * (1 - t) ** 2;
}

/** Lines on the floor plane, each cut into pieces that carry their own fade. */
function fadedLines(
  name: string,
  lines: readonly Line[],
  css: string,
  strength: number
): LineSegments {
  const color = new Color(css);
  const positions: number[] = [];
  const colors: number[] = [];
  const pieces = MODEL_FLOOR.segments;
  const at = ([x1, z1, x2, z2]: Line, t: number) => {
    const x = x1 + (x2 - x1) * t;
    const z = z1 + (z2 - z1) * t;
    positions.push(x, 0, z);
    colors.push(color.r, color.g, color.b, fade(Math.hypot(x, z), strength));
  };
  for (const line of lines) {
    for (let piece = 0; piece < pieces; piece += 1) {
      at(line, piece / pieces);
      at(line, (piece + 1) / pieces);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 4));
  const segments = new LineSegments(
    geometry,
    new LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
    })
  );
  segments.name = name;
  return segments;
}

/**
 * The live view's floor: a grid on the plane just under the model's lowest
 * point, centered under the model and fading out with distance, with the X
 * axis and the Z axis drawn through its center in their own colors. It says
 * where down is and shows the lens's perspective; it is never part of the View.
 */
export function createModelFloor(
  bounds: Box3,
  palette: ModelFloorPalette
): ModelFloor {
  const { cell, extent, drop, gridAlpha, axisAlpha } = MODEL_FLOOR;
  const steps = Math.round(extent / cell);
  const grid: Line[] = [];
  for (let step = -steps; step <= steps; step += 1) {
    if (step === 0) {
      continue;
    }
    const offset = step * cell;
    grid.push(
      [-extent, offset, extent, offset],
      [offset, -extent, offset, extent]
    );
  }
  const group = new Group();
  group.name = "model-floor";
  group.add(
    fadedLines("grid", grid, palette.grid, gridAlpha),
    fadedLines("axis-x", [[-extent, 0, extent, 0]], palette.x, axisAlpha),
    fadedLines("axis-z", [[0, -extent, 0, extent]], palette.z, axisAlpha)
  );
  const centerX = (bounds.min.x + bounds.max.x) / 2;
  const centerZ = (bounds.min.z + bounds.max.z) / 2;
  group.position.set(centerX, bounds.min.y - drop, centerZ);
  return {
    group,
    dispose: () => {
      for (const child of group.children) {
        if (child instanceof LineSegments) {
          child.geometry.dispose();
          if (child.material instanceof LineBasicMaterial) {
            child.material.dispose();
          }
        }
      }
    },
  };
}
