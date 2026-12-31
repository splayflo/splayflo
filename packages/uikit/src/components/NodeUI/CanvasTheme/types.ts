export type CanvasThemeMode = "dark" | "light";

export type CanvasThemeFamilyId = "schematic" | "stargaze" | "aurora" | "drift";

export type CanvasGridTexture = {
  kind: "grid";
  /** 26px minor-line color (rgba string). */
  minor: string;
  /** 130px major-line color (rgba string). */
  major: string;
};

export type CanvasStarsTexture = { kind: "stars" };

export type DriftRgb = readonly [number, number, number];

/** Inclusive range a value is drawn from. */
export type DriftRange = readonly [number, number];

/** One channel as a line over lightness: `channel = slope * L + offset`. */
export type DriftChannelLine = readonly [slope: number, offset: number];

/**
 * The broad gas-and-dust clouds: lightness from a domain-warped fBm, matched
 * to a measured histogram, then coloured channel by channel.
 */
export type DriftMistSpec = {
  seed: number;
  /** Repeat period on screen at zoom 1, CSS px. */
  tile: number;
  /** Texels across the period. The mist holds no fine detail, so it is stored coarse and drawn smoothed. */
  texels: number;
  /** Lattice cells across the period at the broadest octave. */
  basePeriod: number;
  octaves: number;
  persistence: number;
  /** Warp displacement, in periods. */
  warp: number;
  warpPeriod: number;
  warpOctaves: number;
  /**
   * Lightness by percentile of the field's values, percentiles ascending; the
   * field is matched to it exactly. Lightness that falls as the percentile
   * rises inverts the clouds: the densest gas becomes the darkest.
   */
  quantiles: readonly (readonly [percentile: number, lightness: number])[];
  colour: readonly [DriftChannelLine, DriftChannelLine, DriftChannelLine];
};

/** Short strokes stamped into the detail tile: scratches, flakes, paper fibres. */
export type DriftStrokeClass = {
  /** Strokes per million px. */
  density: number;
  /** Lightness each adds at its middle (negative darkens). */
  lift: DriftRange;
  /** Length, px. */
  length: DriftRange;
  /** Mean direction (radians, y down) and the spread either side of it. */
  angle: number;
  spread: number;
};

/** Grain, dust specks and strokes: a transparent tile laid over the mist. */
export type DriftDetailSpec = {
  seed: number;
  /** Repeat period, CSS px (one texel per px). */
  tile: number;
  /** Std of per-pixel grain, in lightness units. */
  grain: number;
  /** Std of grain softened over about 2 px. */
  softGrain: number;
  /** Specks per million px, and the lightness each adds (negative darkens). */
  dust: number;
  dustLift: DriftRange;
  strokes: readonly DriftStrokeClass[];
  /** Mist lightness the tile's alpha is computed against. */
  reference: number;
  /** Colours a pixel lightens toward and darkens toward. */
  lift: DriftRgb;
  sink: DriftRgb;
};

export type DriftFleckClass = {
  /** Flecks per million px of the plane at zoom 1. */
  density: number;
  /** Long-axis diameter, CSS px. */
  size: DriftRange;
  aspect: DriftRange;
  alpha: DriftRange;
  /** Edge blur as a fraction of the radius. */
  softness: DriftRange;
  /** Most a rim can darken, 0..1; each fleck draws its own up to this. */
  rim: number;
  /** How lumpy the outline is, as a fraction of the radius per harmonic. */
  wobble: number;
  /** How much darker the core is than the body; negative is a paler core. */
  core: DriftRange;
  /** Most opacity of the dark halo just outside the edge. */
  halo: number;
  /**
   * `screen` draws the class as light: it brightens what is under it and keeps
   * its hue, as a glow in the petrol mist should. Painted over, a pale fleck
   * turns the teal under its soft edge grey. Absent, flecks are painted over.
   */
  blend?: "screen";
  /**
   * How strongly each fleck is lit from one side, 0..1: brighter toward a
   * random direction, with a crescent of highlight inside the lit edge, as a
   * translucent flake catches light. Absent, flecks are lit evenly.
   */
  sheen?: number;
  /**
   * How far the mottle inside moves the shade, either way. Absent, it is
   * 0.1 on a crisp fleck and fades to none as the edge softens.
   */
  texture?: number;
  /**
   * `even` spreads the class out, each fleck in the most open of a few
   * candidate spots, so it never clusters. Absent, the scatter is uniform,
   * which clumps the way dust does.
   */
  spacing?: "even";
  colours: readonly DriftRgb[];
};

/** One parallax plane of flecks, repeated every `period` px. */
export type DriftPlaneSpec = {
  depth: number;
  period: number;
  seed: number;
  /**
   * Zoomed out, a plane shrinks by its scale and shows 1 / scale² more of
   * itself. With `zoomFade` k, its opacity is scale^k below zoom 1; 2 keeps
   * the flecks' weight on screen the same at every zoom. Absent, no fade.
   */
  zoomFade?: number;
  classes: readonly DriftFleckClass[];
};

export type DriftSpec = {
  /** Parallax depth of the mist and its detail. */
  depth: number;
  mist: DriftMistSpec;
  detail: DriftDetailSpec;
  /** Fleck planes, far first. */
  planes: readonly DriftPlaneSpec[];
};

export type DriftFleck = {
  /** Plane position, CSS px. */
  x: number;
  y: number;
  /** Radii along and across the long axis, CSS px. */
  rx: number;
  ry: number;
  angle: number;
  alpha: number;
  softness: number;
  rim: number;
  wobble: number;
  core: number;
  halo: number;
  blend: "source-over" | "screen";
  sheen: number;
  texture?: number;
  colour: DriftRgb;
  /** Seed for the fleck's outline and the mottle inside it. */
  grit: number;
};

export type CanvasDriftTexture = {
  kind: "drift";
  spec: DriftSpec;
};

export type CanvasTexture =
  | CanvasGridTexture
  | CanvasStarsTexture
  | CanvasDriftTexture;

export type CanvasScheme = {
  /** Deep-link + CSS-class id, byte-identical to the mockups. */
  schemeId: string;
  /** Menu label for this mode (Stargaze vs Star Chart). */
  label: string;
  /** Menu swatch color. */
  swatch: string;
  texture: CanvasTexture;
};

export type CanvasThemeFamily = {
  familyId: CanvasThemeFamilyId;
  dark: CanvasScheme;
  light: CanvasScheme;
};

export type StarFieldLayerSpec = {
  /**
   * Parallax exponent applied to the canvas zoom. Lower = further away: the
   * layer scales and translates less than the canvas.
   */
  depth: number;
  count: number;
  /**
   * Tile edge in flow units. Sized per layer so the on-screen repeat period
   * stays near the viewport width even at minimum zoom — a nearer layer is
   * scaled down harder, so it needs a bigger tile to repeat as rarely.
   */
  tileSize: number;
  /** Multiplier on the params' star radius — nearer stars read larger. */
  sizeScale: number;
  /** Multiplier on the params' star alpha — further stars read dimmer. */
  alphaScale: number;
  /** PRNG seed. Distinct per layer, so layers never share positions. */
  seed: number;
};

export type StarFieldLayer = {
  depth: number;
  tileSize: number;
  stars: readonly StarFieldStar[];
};

export type StarFieldStar = {
  /** Tile-space position. */
  x: number;
  y: number;
  /** Screen-pixel radius at zoom 1. */
  radius: number;
  alpha: number;
  /** `rgb(r,g,b)` ink for this mode. */
  fill: string;
};

export type StarFieldParams = {
  r: number;
  g: number;
  b: number;
  alphaMin: number;
  alphaMax: number;
  sizeSmall: number;
  sizeLarge: number;
};
