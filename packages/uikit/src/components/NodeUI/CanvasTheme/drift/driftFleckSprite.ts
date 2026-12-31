import { mulberry32 } from "@/components/NodeUI/CanvasTheme/mulberry32";
import type { DriftFleck } from "@/components/NodeUI/CanvasTheme/types";
import {
  DRIFT_FLECK_HALO_AT,
  DRIFT_FLECK_HARMONICS,
  driftFleckReach,
} from "./driftFleckReach";

/** A fleck drawn into its own square; the fleck's centre is the square's. */
export type DriftFleckSprite = {
  /** Edge length, device px. */
  size: number;
  /** Straight-alpha RGBA for `ImageData`. */
  pixels: Uint8ClampedArray<ArrayBuffer>;
};

/** A crisp edge's pixels take nine coverage samples; the rest are wholly in or out. */
const SAMPLES = [-1 / 3, 0, 1 / 3];
/** How far the inside mottle moves the shade, either way, on a crisp fleck, unless its class sets `texture`. */
const MOTTLE = 0.1;
/**
 * Softness from which a fleck is defocused: a Gaussian glow with no mottle.
 * A smoothstep edge has a flat top and a shoulder, and a core inside it adds
 * a second contour; blurred over a large fleck, that read as the halos of a
 * local-contrast filter turned up, not as something out of focus.
 */
const DEFOCUS_AT = 0.5;
/**
 * A defocused fleck's opacity is `exp(-FALLOFF · r³)`: flatter across the
 * body than a Gaussian, like a disc out of focus, and 20% at its radius,
 * with no shoulder anywhere.
 */
const FALLOFF = 1.6;
/** Where the dark outline sits, as a fraction of the outline's radius, and its half width. */
const RIM_AT = 0.88;
const RIM_WIDTH = 0.12;
/** Half width of the halo's darkening, as a fraction of the radius. */
const HALO_WIDTH = 0.14;

/** Sheen: how much brighter the lit side is than the middle, at the edge. */
const SHEEN_SLOPE = 0.4;
/** Sheen: the crescent's peak brightening and opacity, where it sits and its half width. */
const SHEEN_CRESCENT = 0.35;
const SHEEN_OPACITY = 0.4;
const SHEEN_AT = 0.62;
const SHEEN_WIDTH = 0.3;

type Harmonic = { order: number; cos: number; sin: number };

/**
 * One fleck at `scale` device px per CSS px. The concept's flecks are grains,
 * not dots: a lumpy outline (a few low harmonics of the radius, `wobble`), a
 * crisp edge, a core darker or paler than the body (`core`), a dark outline
 * just inside the edge (`rim`), a faint dark halo just outside it (`halo`),
 * a mottle inside at about 1 CSS px, which fades out as the edge softens (a
 * defocused fleck is a smooth glow), and a `sheen`: lit from one side, with
 * a crescent of highlight inside the lit edge, the way the concept's large
 * translucent flakes catch light.
 *
 * Sprites are drawn as their flecks come into view, so this stays cheap: only
 * pixels on the edge are supersampled, the outline is read without
 * trigonometry, and shade is taken once per pixel.
 */
export function driftFleckSprite(
  fleck: DriftFleck,
  scale: number
): DriftFleckSprite {
  const softness = Math.max(0.06, fleck.softness);
  const random = mulberry32(fleck.grit);
  // a·cos(kθ + φ) = a·cos φ·cos kθ − a·sin φ·sin kθ, so the angle never needs atan2.
  const harmonics: Harmonic[] = DRIFT_FLECK_HARMONICS.map((order) => {
    const amount = (fleck.wobble * random()) / Math.sqrt(order - 1);
    const phase = random() * Math.PI * 2;
    return {
      order,
      cos: amount * Math.cos(phase),
      sin: amount * Math.sin(phase),
    };
  });
  const light = random() * Math.PI * 2;
  const lightX = Math.cos(light);
  const lightY = Math.sin(light);
  const reach = driftFleckReach(fleck);
  const half = Math.ceil(reach * scale);
  const size = half * 2;
  // The mottle: random values on a grid a quarter of the short radius apart
  // (at least 1 CSS px), read bilinearly, so a large flake is blotchy, not
  // sandy.
  const cell = Math.max(1, Math.min(fleck.rx, fleck.ry) / 4);
  const grid = Math.ceil((reach * 2) / cell) + 2;
  const mottle = Float32Array.from(
    { length: grid * grid },
    () => random() * 2 - 1
  );
  const pixels = new Uint8ClampedArray(size * size * 4);
  const cos = Math.cos(fleck.angle);
  const sin = Math.sin(fleck.angle);
  // One device px, in units of the outline's radius: the edge band to supersample.
  const pixel = 1 / (Math.min(fleck.rx, fleck.ry) * scale);
  const haloEnd = fleck.halo > 0 ? 1 + softness + DRIFT_FLECK_HALO_AT * 2 : 0;
  // An edge whose blur spans four device px or more is smooth sampled once.
  const crisp = (2 * softness) / pixel < 4;
  const defocused = fleck.softness >= DEFOCUS_AT;
  const grain =
    fleck.texture ?? MOTTLE * Math.max(0, 1 - softness / DEFOCUS_AT);
  const radialAt = (x: number, y: number) => {
    const u = (x * cos + y * sin) / fleck.rx;
    const v = (y * cos - x * sin) / fleck.ry;
    const distance = Math.sqrt(u * u + v * v);
    return distance === 0
      ? 0
      : distance / outline(harmonics, u / distance, v / distance);
  };
  for (let row = 0; row < size; row++) {
    for (let column = 0; column < size; column++) {
      const x = (column + 0.5 - half) / scale;
      const y = (row + 0.5 - half) / scale;
      const radial = radialAt(x, y);
      if (radial > Math.max(1 + softness + pixel, haloEnd)) {
        continue;
      }
      let cover: number;
      if (defocused) {
        cover = Math.exp(-FALLOFF * radial * radial * radial);
      } else if (!crisp) {
        cover = edge(radial, softness);
      } else if (Math.abs(radial - 1) < softness + pixel * 1.5) {
        cover = 0;
        for (const dy of SAMPLES) {
          for (const dx of SAMPLES) {
            cover += edge(radialAt(x + dx / scale, y + dy / scale), softness);
          }
        }
        cover /= SAMPLES.length * SAMPLES.length;
      } else {
        cover = radial < 1 ? 1 : 0;
      }
      let lit = 0;
      let crescent = 0;
      if (fleck.sheen > 0) {
        const u = (x * cos + y * sin) / fleck.rx;
        const v = (y * cos - x * sin) / fleck.ry;
        const facing = u * lightX + v * lightY;
        const distance = Math.sqrt(u * u + v * v);
        const toward = distance > 0 ? Math.max(0, facing / distance) : 0;
        lit = fleck.sheen * SHEEN_SLOPE * facing;
        crescent =
          fleck.sheen * bump(radial - SHEEN_AT, SHEEN_WIDTH) * toward ** 2;
      }
      const shade =
        1 +
        lit +
        SHEEN_CRESCENT * crescent -
        fleck.core *
          (defocused
            ? Math.exp(-3 * radial * radial)
            : 1 - smoothstep(0.3, 0.85, radial)) -
        fleck.rim * 0.5 * bump(radial - RIM_AT, RIM_WIDTH) +
        grain *
          sampleGrid(mottle, grid, (x + reach) / cell, (y + reach) / cell);
      const bodyAlpha = Math.min(
        1,
        cover * fleck.alpha * (1 + SHEEN_OPACITY * crescent)
      );
      const haloAlpha =
        fleck.halo *
        (1 - cover) *
        bump(radial - 1 - softness - DRIFT_FLECK_HALO_AT, HALO_WIDTH) *
        (1 - bodyAlpha);
      const alpha = bodyAlpha + haloAlpha;
      if (alpha <= 0.003) {
        continue;
      }
      // The halo is black: its share of the alpha only darkens what is under it.
      const tone = (shade * bodyAlpha) / alpha;
      const index = (row * size + column) * 4;
      pixels[index] = fleck.colour[0] * tone;
      pixels[index + 1] = fleck.colour[1] * tone;
      pixels[index + 2] = fleck.colour[2] * tone;
      pixels[index + 3] = alpha * 255;
    }
  }
  return { size, pixels };
}

/** The outline's radius along the unit direction `(c, s)`: 1 plus its harmonics. */
function outline(harmonics: readonly Harmonic[], c: number, s: number): number {
  // cos kθ and sin kθ by the angle-addition recurrence, from k = 1.
  let cosK = c;
  let sinK = s;
  let order = 1;
  let radius = 1;
  for (const harmonic of harmonics) {
    while (order < harmonic.order) {
      const next = cosK * c - sinK * s;
      sinK = sinK * c + cosK * s;
      cosK = next;
      order++;
    }
    radius += harmonic.cos * cosK - harmonic.sin * sinK;
  }
  return radius;
}

/** Coverage at a radial position: 1 well inside, 0 well outside, smooth across the edge. */
function edge(radial: number, softness: number): number {
  return smoothstep(1 + softness, 1 - softness, radial);
}

/** 0 at `from`, 1 at `to`, smooth in between; either order. */
function smoothstep(from: number, to: number, value: number): number {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

/** A smooth bump of half width `width`: 1 at 0, 0 from `width` out. */
function bump(offset: number, width: number): number {
  const t = 1 - (offset / width) ** 2;
  return t > 0 ? t * t : 0;
}

function sampleGrid(
  values: Float32Array,
  grid: number,
  x: number,
  y: number
): number {
  const column = Math.min(grid - 2, Math.max(0, Math.floor(x)));
  const row = Math.min(grid - 2, Math.max(0, Math.floor(y)));
  const fx = Math.min(1, Math.max(0, x - column));
  const fy = Math.min(1, Math.max(0, y - row));
  const index = row * grid + column;
  const top = (values[index] ?? 0) * (1 - fx) + (values[index + 1] ?? 0) * fx;
  const bottom =
    (values[index + grid] ?? 0) * (1 - fx) +
    (values[index + grid + 1] ?? 0) * fx;
  return top * (1 - fy) + bottom * fy;
}
