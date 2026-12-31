import type {
  CanvasThemeFamily,
  DriftFleckClass,
  DriftSpec,
  StarFieldLayerSpec,
  StarFieldParams,
} from "./types";

/**
 * Where Drift's flecks sit and how large they are, shared by both schemes:
 * the same seeds and ranges place the same marks, so switching appearance
 * keeps every fleck in place and changes only its colour and opacity.
 */
const DRIFT_SPECKS = {
  density: 50,
  size: [2, 3.6],
  aspect: [1, 1.25],
  softness: [0.25, 0.45],
  rim: 0,
  wobble: 0.06,
} satisfies Omit<DriftFleckClass, "alpha" | "colours" | "core" | "halo">;
const DRIFT_BEADS = {
  density: 60,
  size: [4.6, 7.4],
  aspect: [1, 1.2],
  softness: [0.08, 0.16],
  rim: 0.8,
  wobble: 0.06,
} satisfies Omit<DriftFleckClass, "alpha" | "colours" | "core" | "halo">;
const DRIFT_BLURS = {
  density: 9,
  size: [12, 22],
  aspect: [1.2, 1.7],
  softness: [0.6, 0.9],
  rim: 0,
  wobble: 0.04,
  // Large flakes catch the eye, so a clump of them reads as a pattern.
  spacing: "even",
} satisfies Omit<DriftFleckClass, "alpha" | "colours" | "core" | "halo">;
const DRIFT_NEAR_BEADS = {
  density: 10,
  size: [5.4, 8],
  aspect: [1, 1.15],
  softness: [0.1, 0.2],
  rim: 0.7,
  wobble: 0.06,
} satisfies Omit<DriftFleckClass, "alpha" | "colours" | "core" | "halo">;
const DRIFT_MID_PLANE = { depth: 0.28, period: 2400, seed: 419 };
/**
 * The near plane shrinks most when zoomed out, so it fades as it shrinks: at
 * the minimum zoom its large flakes would otherwise be 4.4× as many on
 * screen, small and bright, and catch the eye.
 */
const DRIFT_NEAR_PLANE = { depth: 0.46, period: 3200, seed: 631, zoomFade: 2 };

/**
 * Drift, dark: petrol mist with pale mineral flecks, rebuilt from the
 * selected concept board.
 *
 * The numbers were measured on the board's dark canvas with the interface
 * masked out, at 1.2 CSS px per board px (a Muse card is about 1.2× the
 * board's): the mist's lightness percentiles and its colour as a line over
 * lightness, and the grain's strength in bands from 1 px to 60 px. The flecks
 * were counted and sampled the same way. The folder's README says how to
 * compare a change against the board.
 */
export const DRIFT_DARK = {
  depth: 0.12,
  mist: {
    seed: 7,
    tile: 3072,
    texels: 512,
    basePeriod: 2,
    octaves: 5,
    persistence: 0.55,
    warp: 0.06,
    warpPeriod: 4,
    warpOctaves: 3,
    // The board's percentiles, with the dark half deepened: its darkest lanes
    // lie mostly under the cards, so the visible pixels undercount them.
    quantiles: [
      [0, 21],
      [1, 23],
      [5, 24.8],
      [10, 26.5],
      [25, 29.8],
      [50, 34.5],
      [75, 41],
      [90, 46],
      [95, 49],
      [99, 51.5],
      [100, 54],
    ],
    colour: [
      [0.5314, -11.704],
      [1.1175, 2.335],
      [1.2163, 11.333],
    ],
  },
  detail: {
    seed: 11,
    tile: 1024,
    grain: 0.85,
    softGrain: 0.65,
    dust: 1400,
    dustLift: [6, 34],
    strokes: [
      // Fine scratches, mostly running up to the right.
      {
        density: 220,
        lift: [3, 7],
        length: [10, 44],
        angle: -0.75,
        spread: 0.5,
      },
      // Pale flakes: dust caught as short dashes.
      {
        density: 650,
        lift: [12, 30],
        length: [2.5, 7],
        angle: -0.6,
        spread: 0.9,
      },
    ],
    reference: 36,
    lift: [168, 186, 182],
    sink: [0, 10, 18],
  },
  planes: [
    {
      ...DRIFT_MID_PLANE,
      classes: [
        {
          ...DRIFT_SPECKS,
          core: [0, 0],
          halo: 0,
          alpha: [0.18, 0.5],
          colours: [
            [150, 172, 168],
            [160, 166, 146],
          ],
        },
        {
          // Most have a core darker than their pale body; a few, a paler one.
          ...DRIFT_BEADS,
          core: [-0.1, 0.4],
          halo: 0.22,
          alpha: [0.65, 0.92],
          colours: [
            [118, 130, 122],
            [124, 132, 122],
            [112, 126, 124],
            [128, 132, 118],
          ],
        },
      ],
    },
    {
      ...DRIFT_NEAR_PLANE,
      classes: [
        {
          // The board's large flakes are translucent ovoids, not blurs: a
          // soft but defined edge, lit from one side with a crescent of
          // highlight, a faint darker rim. They add light (+67, +51, +33 at
          // the board's brightest), warm, and keep the teal under them.
          ...DRIFT_BLURS,
          softness: [0.25, 0.42],
          wobble: 0.03,
          rim: 0.35,
          sheen: 1,
          texture: 0.16,
          blend: "screen",
          core: [-0.45, -0.15],
          halo: 0,
          alpha: [0.45, 0.7],
          colours: [
            [104, 94, 66],
            [92, 96, 74],
          ],
        },
        {
          ...DRIFT_NEAR_BEADS,
          core: [-0.1, 0.4],
          halo: 0.22,
          alpha: [0.6, 0.85],
          colours: [
            [134, 138, 114],
            [122, 134, 124],
          ],
        },
      ],
    },
  ],
} satisfies DriftSpec;

/** Drift, light: warm parchment; its flecks were measured on the board's light canvas. */
export const DRIFT_LIGHT = {
  depth: DRIFT_DARK.depth,
  mist: {
    ...DRIFT_DARK.mist,
    // The petrol mist's own clouds, inverted: where the dark scheme's gas is
    // densest, the parchment carries a cool grey-teal wash; between clouds
    // it is warm cream. The board's light canvas was nearly flat (lightness
    // 230 to 239); this spans 221 to 244 so the clouds read.
    quantiles: [
      [0, 244],
      [1, 243],
      [5, 242],
      [10, 241],
      [25, 239],
      [50, 236],
      [75, 232],
      [90, 228],
      [95, 226],
      [99, 223],
      [100, 221],
    ],
    // Warm cream (252, 244, 226) at the light end, grey-teal (212, 223, 220)
    // at the dark end.
    colour: [
      [1.714, -166.5],
      [0.905, 23.1],
      [0.286, 156.5],
    ],
  },
  detail: {
    ...DRIFT_DARK.detail,
    grain: 0.85,
    softGrain: 0.85,
    dust: 1200,
    dustLift: [-3, -14],
    strokes: [
      // Paper fibres, any direction.
      {
        density: 140,
        lift: [-5, -12],
        length: [4, 16],
        angle: 0,
        spread: Math.PI,
      },
    ],
    reference: 236,
    lift: [255, 253, 244],
    sink: [70, 84, 90],
  },
  planes: [
    {
      ...DRIFT_MID_PLANE,
      classes: [
        {
          ...DRIFT_SPECKS,
          core: [0, 0],
          halo: 0,
          alpha: [0.2, 0.45],
          colours: [
            [130, 150, 156],
            [170, 150, 120],
          ],
        },
        {
          // Paper takes smaller, paler slate dots than the petrol mist's beads.
          ...DRIFT_BEADS,
          size: [3.6, 5.6],
          // Slate rings around a paler centre, with no halo on paper.
          core: [-0.35, 0],
          halo: 0,
          alpha: [0.4, 0.62],
          colours: [
            [128, 152, 162],
            [140, 162, 170],
            [118, 142, 154],
          ],
        },
      ],
    },
    {
      ...DRIFT_NEAR_PLANE,
      classes: [
        {
          ...DRIFT_BLURS,
          size: [9, 15],
          core: [-0.2, 0],
          halo: 0,
          alpha: [0.25, 0.42],
          colours: [
            [168, 198, 212],
            [214, 186, 138],
          ],
        },
        {
          ...DRIFT_NEAR_BEADS,
          size: [4, 6],
          core: [-0.35, 0],
          halo: 0,
          alpha: [0.4, 0.6],
          colours: [
            [124, 148, 158],
            [196, 170, 128],
          ],
        },
        {
          // Soft blue and tan stains, which only the parchment shows. Last,
          // so the classes before it keep the dark scheme's positions.
          density: 45,
          size: [7, 12],
          aspect: [1, 1.4],
          alpha: [0.3, 0.5],
          softness: [0.45, 0.7],
          rim: 0,
          wobble: 0.16,
          core: [-0.2, 0.1],
          halo: 0,
          colours: [
            [170, 200, 214],
            [216, 190, 142],
            [190, 204, 206],
          ],
        },
      ],
    },
  ],
} satisfies DriftSpec;

export const CANVAS_THEMES = [
  {
    familyId: "schematic",
    dark: {
      schemeId: "schematic2",
      label: "Schematic",
      swatch: "#38bdf8",
      texture: {
        kind: "grid",
        minor: "var(--schematic-grid-minor-dark)",
        major: "var(--schematic-grid-major-dark)",
      },
    },
    light: {
      schemeId: "schematiclight",
      label: "Schematic",
      swatch: "#0284c7",
      texture: {
        kind: "grid",
        minor: "var(--schematic-grid-minor-light)",
        major: "var(--schematic-grid-major-light)",
      },
    },
  },
  {
    familyId: "stargaze",
    dark: {
      schemeId: "stargaze",
      label: "Stargaze",
      swatch: "#a9bcff",
      texture: { kind: "stars" },
    },
    light: {
      schemeId: "starchart",
      label: "Star Chart",
      swatch: "#6474e0",
      texture: { kind: "stars" },
    },
  },
  {
    familyId: "aurora",
    dark: {
      schemeId: "auroragrid",
      label: "Aurora Grid",
      swatch: "#4fc3e8",
      texture: {
        kind: "grid",
        minor: "rgba(130,180,255,.04)",
        major: "rgba(130,180,255,.09)",
      },
    },
    light: {
      schemeId: "auroralight",
      label: "Aurora Light",
      swatch: "#0284c7",
      texture: {
        kind: "grid",
        minor: "rgba(90,120,200,.04)",
        major: "rgba(90,120,200,.09)",
      },
    },
  },
  {
    familyId: "drift",
    dark: {
      schemeId: "drift",
      label: "Drift",
      swatch: "#2aa198",
      texture: { kind: "drift", spec: DRIFT_DARK },
    },
    light: {
      schemeId: "driftlight",
      label: "Drift",
      swatch: "#9b926f",
      texture: { kind: "drift", spec: DRIFT_LIGHT },
    },
  },
] satisfies CanvasThemeFamily[];

/** starFieldBackground draw params — same seed/order, per-mode ink (concept-c-light §4). */
export const STARFIELD_PARAMS = {
  dark: {
    r: 230,
    g: 238,
    b: 255,
    alphaMin: 0.22,
    alphaMax: 0.82,
    sizeSmall: 1,
    sizeLarge: 1.6,
  },
  light: {
    r: 88,
    g: 102,
    b: 190,
    alphaMin: 0.22,
    alphaMax: 0.55,
    sizeSmall: 1.3,
    sizeLarge: 2,
  },
} satisfies Record<"dark" | "light", StarFieldParams>;

/**
 * Three parallax layers, far → near.
 *
 * `depth` is closeness: it is both the fraction of canvas translation the layer
 * drifts at and the zoom exponent it scales by. Size and alpha follow the same
 * ordering, so the layer that moves fastest is also the largest and brightest —
 * that agreement is the whole depth cue, and breaking it reads as wrong even
 * when the motion is right.
 *
 * Per-layer density is the mockup's 54-per-1200² budget split 4:3:2, so the sky
 * is no denser at zoom 1 than the original single layer. `tileSize` then grows
 * with `depth` (and `count` with its area, holding density fixed) because a
 * nearer layer is scaled down harder: at minimum zoom all three tiles land near
 * 1100–1250 flow units on screen, so none of them repeats more than about once
 * across a viewport. Equal tiles put the near layer's period at ~330px, which
 * read as columns.
 */
export const STAR_LAYERS = [
  {
    depth: 0.3,
    count: 67,
    tileSize: 2000,
    sizeScale: 0.75,
    alphaScale: 0.7,
    seed: 42,
  },
  {
    depth: 0.55,
    count: 98,
    tileSize: 2800,
    sizeScale: 1,
    alphaScale: 1,
    seed: 1337,
  },
  {
    depth: 0.8,
    count: 133,
    tileSize: 4000,
    sizeScale: 1.4,
    alphaScale: 1.15,
    seed: 90_210,
  },
] satisfies StarFieldLayerSpec[];
