import { mulberry32 } from "@/components/NodeUI/CanvasTheme/mulberry32";
import type { DriftDetailSpec } from "@/components/NodeUI/CanvasTheme/types";

/** A 1-2-1 blur on both axes shrinks unit white noise to this std. */
const BINOMIAL_STD = 0.375;
/** Strokes are stamped this often along their length, px. */
const STROKE_STEP = 0.7;
/** How much a stroke's direction turns per px, at most, either way. */
const STROKE_BEND = 0.02;

/**
 * Signed lightness offsets for one square detail tile: white grain, the same
 * grain softened, then dust specks and short strokes (scratches, flakes,
 * fibres) stamped with wrapping, so the tile repeats without a seam.
 *
 * Nothing here varies at a scale between the grain and the mist. A noise
 * mottle once filled that gap and read as evenly sized dark spots all over
 * the fog; the concept's fog is smooth there, and its texture comes from
 * marks: specks and strokes.
 */
export function driftDetailLightness(spec: DriftDetailSpec): Float32Array {
  const size = spec.tile;
  const count = size * size;
  const random = mulberry32(spec.seed);
  const white = new Float32Array(count);
  for (let index = 0; index < count; index += 2) {
    // Box-Muller: two independent normals per pair of uniforms.
    const radius = Math.sqrt(-2 * Math.log(Math.max(1e-12, random())));
    const angle = 2 * Math.PI * random();
    white[index] = radius * Math.cos(angle);
    white[index + 1] = radius * Math.sin(angle);
  }
  const soft = blurWrapped(blurWrapped(white, size, 1), size, size);
  const out = new Float32Array(count);
  // The soft grain is read from a shifted row so it does not echo the white.
  const shift = Math.floor(size / 2) * size;
  const softWeight = spec.softGrain / BINOMIAL_STD;
  for (let index = 0; index < count; index++) {
    const shifted =
      index + shift < count ? index + shift : index + shift - count;
    out[index] =
      (white[index] ?? 0) * spec.grain + (soft[shifted] ?? 0) * softWeight;
  }
  const scatter = mulberry32(spec.seed + 977);
  const area = count / 1e6;
  const dust = Math.round(spec.dust * area);
  for (let index = 0; index < dust; index++) {
    // Cubed, so most specks are faint and a few are bright.
    const strength = scatter() ** 3;
    const lift =
      spec.dustLift[0] + (spec.dustLift[1] - spec.dustLift[0]) * strength;
    stamp(out, size, {
      x: scatter() * size,
      y: scatter() * size,
      radius: 0.45 + scatter() * 0.5,
      lift,
    });
  }
  for (const stroke of spec.strokes) {
    const strokes = Math.round(stroke.density * area);
    for (let index = 0; index < strokes; index++) {
      let x = scatter() * size;
      let y = scatter() * size;
      let angle = stroke.angle + (scatter() - 0.5) * 2 * stroke.spread;
      const bend = (scatter() - 0.5) * 2 * STROKE_BEND;
      const length =
        stroke.length[0] + (stroke.length[1] - stroke.length[0]) * scatter();
      const lift =
        stroke.lift[0] + (stroke.lift[1] - stroke.lift[0]) * scatter();
      for (let travelled = 0; travelled < length; travelled += STROKE_STEP) {
        // Tapered at both ends; the 2.2 undoes the overlap of dabs 0.7 px apart.
        const taper = Math.sin(
          (Math.PI * (travelled + STROKE_STEP / 2)) / length
        );
        stamp(out, size, { x, y, radius: 0.42, lift: (lift * taper) / 2.2 });
        x += Math.cos(angle) * STROKE_STEP;
        y += Math.sin(angle) * STROKE_STEP;
        angle += bend * STROKE_STEP;
      }
    }
  }
  return out;
}

/**
 * 1-2-1 blur along one axis of a wrapping square: `stride` 1 blurs along
 * rows, `stride` = `size` along columns.
 */
function blurWrapped(
  input: Float32Array,
  size: number,
  stride: number
): Float32Array {
  const out = new Float32Array(input.length);
  const across = stride === 1 ? size : 1;
  for (let line = 0; line < size; line++) {
    const start = line * across;
    for (let along = 0; along < size; along++) {
      const here = start + along * stride;
      const before = along === 0 ? here + (size - 1) * stride : here - stride;
      const after =
        along === size - 1 ? here - (size - 1) * stride : here + stride;
      out[here] =
        ((input[before] ?? 0) + 2 * (input[here] ?? 0) + (input[after] ?? 0)) /
        4;
    }
  }
  return out;
}

/** Adds a Gaussian dab of `lift` at `(x, y)`, wrapping at the edges. */
function stamp(
  out: Float32Array,
  size: number,
  { x, y, radius, lift }: { x: number; y: number; radius: number; lift: number }
) {
  const reach = Math.ceil(radius * 2.5);
  const left = Math.floor(x);
  const top = Math.floor(y);
  for (let dy = -reach; dy <= reach; dy++) {
    for (let dx = -reach; dx <= reach; dx++) {
      const distance = (left + dx + 0.5 - x) ** 2 + (top + dy + 0.5 - y) ** 2;
      const weight = Math.exp(-distance / (2 * radius * radius));
      if (weight < 0.02) {
        continue;
      }
      const column = (((left + dx) % size) + size) % size;
      const row = (((top + dy) % size) + size) % size;
      out[row * size + column] =
        (out[row * size + column] ?? 0) + lift * weight;
    }
  }
}
