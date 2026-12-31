import type {
  ModelLight,
  ModelLightRig,
  ModelLook,
  ModelNote,
  ModelShading,
  ModelView,
} from "./types";

/** The angle a new card opens at, and a double-click returns to. */
export const DEFAULT_MODEL_VIEW: ModelView = {
  azimuth: 30,
  elevation: 15,
  lens: 50,
};

/** Straight up or down leaves the camera's roll undefined. */
export const MODEL_VIEW_ELEVATION_RANGE = [-85, 85] as const;

/** Wide (strong perspective) to long (flat), as a 35 mm-equivalent focal length. */
export const MODEL_VIEW_LENS_RANGE_MM = [18, 135] as const;

/** The View picture's long side. */
export const MODEL_VIEW_LONG_SIDE_PX = 2048;

/** The live view pops out at least this many screen pixels square. */
export const MODEL_VIEW_MIN_POP_PX = 480;

/**
 * Names the render setup in a View's key. Raise it whenever the light, the
 * framing or the size changes, so every device draws its View again.
 */
export const MODEL_RENDER_SETUP_VERSION = 5;

/** The frame height a 35 mm-equivalent lens is measured against. */
export const MODEL_FRAME_HEIGHT_MM = 24;

/** Room around the whole model, as a share of its bounding sphere. */
export const MODEL_FIT_MARGIN = 1.08;

/** Transparent room left around the tight outline of a drawn View. */
export const MODEL_RENDER_MARGIN_PX = 24;

/** An untextured mesh with no vertex colors is drawn in this light gray clay. */
export const CLAY_COLOR = 0xc8_c8_c8;

/** The light and shading a new card opens with: the studio rig, the file's own colors; Clay with both its details. */
export const DEFAULT_MODEL_LOOK: ModelLook = {
  light: "studio",
  shading: "textured",
  cavity: true,
  occlusion: true,
};

/** What each note says, in the live view and under the card's View. */
export const MODEL_NOTE_TEXT = {
  faceted: "No normals in the file: shown faceted",
  triangles: "Triangles only in this file",
  unmatched: "Shown as triangles: this file's polygons did not match",
} satisfies Record<ModelNote, string>;

/** The light choices, in the order the live view lists them. */
export const MODEL_LIGHT_CHOICES = [
  { value: "studio", label: "Studio" },
  { value: "even", label: "Even" },
  { value: "camera", label: "Camera" },
  { value: "sun", label: "Sun" },
  { value: "rim", label: "Rim" },
] satisfies readonly { value: ModelLight; label: string }[];

/** The shading choices, in the order the live view lists them. */
export const MODEL_SHADING_CHOICES = [
  { value: "textured", label: "Textured" },
  { value: "clay", label: "Clay" },
  { value: "wire", label: "Wire" },
] satisfies readonly { value: ModelShading; label: string }[];

/** Wire shading: the color of the polygon edges drawn over the clay. */
export const MODEL_WIRE_COLOR = 0x3a_3a_3a;

/**
 * The lights, for the stage and the View alike. Each is a room the model
 * stands in (walls and glowing panels, which every surface sees and metal
 * reflects) plus directional lights. Every light but Sun turns with the
 * camera, room and all, as Blender's studio lights do by default: whatever
 * side you look at gets the light the front gets, so no side is left in the
 * dark. Directions in a camera rig: x right, y up, z toward the viewer.
 *
 * - Studio: a big softbox up and to the left, a fill on the right, a strip
 *   above and behind, in a gray room.
 * - Even: a dim room with a big soft panel behind the viewer: what faces you
 *   is brightest, falling off evenly toward every edge, top as bottom.
 * - Camera: one softbox right behind the lens in a dark room, like a flash:
 *   what faces you is brightest, the form falling away toward the edges.
 * - Sun: a sky and a sun high overhead, fixed to the model, over warm ground
 *   that lights the underside a little: the one light with a dark side.
 * - Rim: two tall strips behind the model in a dark room, outlining it.
 */
export const MODEL_LIGHTS = {
  studio: {
    space: "camera",
    environment: {
      sky: 0xff_ff_ff,
      horizon: 0xff_ff_ff,
      ground: 0xff_ff_ff,
      walls: 0.14,
      panels: [
        {
          direction: [-1, 1.1, 1.3],
          width: 6,
          height: 6,
          color: 0xff_ff_ff,
          intensity: 7,
        },
        {
          direction: [1.6, 0.1, 0.8],
          width: 4,
          height: 6,
          color: 0xe8_ee_ff,
          intensity: 0.9,
        },
        {
          direction: [0.3, 1, -1.6],
          width: 8,
          height: 2,
          color: 0xff_f6_ec,
          intensity: 4,
        },
      ],
    },
    lights: [{ color: 0xff_ff_ff, intensity: 1.9, direction: [-1, 1.1, 1.3] }],
  },
  even: {
    space: "camera",
    environment: {
      sky: 0xff_ff_ff,
      horizon: 0xff_ff_ff,
      ground: 0xff_ff_ff,
      walls: 0.12,
      panels: [
        {
          direction: [0, 0, 1],
          width: 16,
          height: 16,
          color: 0xff_ff_ff,
          intensity: 2.4,
        },
      ],
    },
    lights: [],
  },
  camera: {
    space: "camera",
    environment: {
      sky: 0xff_ff_ff,
      horizon: 0xff_ff_ff,
      ground: 0xff_ff_ff,
      walls: 0.05,
      panels: [
        {
          direction: [0.05, 0.15, 1],
          width: 5,
          height: 5,
          color: 0xff_ff_ff,
          intensity: 8,
        },
      ],
    },
    lights: [{ color: 0xff_ff_ff, intensity: 1.8, direction: [0.05, 0.15, 1] }],
  },
  sun: {
    space: "model",
    environment: {
      sky: 0x9f_c3_ff,
      horizon: 0xe8_ee_f5,
      ground: 0x6b_62_58,
      walls: 0.5,
      panels: [
        {
          direction: [0.8, 3, 1.2],
          width: 1.2,
          height: 1.2,
          color: 0xff_e8_c8,
          intensity: 75,
        },
      ],
    },
    lights: [{ color: 0xff_e8_c8, intensity: 2.9, direction: [0.8, 3, 1.2] }],
  },
  rim: {
    space: "camera",
    environment: {
      sky: 0xff_ff_ff,
      horizon: 0xff_ff_ff,
      ground: 0xff_ff_ff,
      walls: 0.04,
      panels: [
        {
          direction: [-1.6, 0.3, -1],
          width: 1.5,
          height: 9,
          color: 0xff_ff_ff,
          intensity: 12,
        },
        {
          direction: [1.6, 0.3, -1],
          width: 1.5,
          height: 9,
          color: 0xff_ff_ff,
          intensity: 12,
        },
        {
          direction: [0, 0.2, 1],
          width: 6,
          height: 6,
          color: 0xff_ff_ff,
          intensity: 1.3,
        },
      ],
    },
    lights: [
      { color: 0xff_ff_ff, intensity: 2.4, direction: [-1.4, 0.8, -1.5] },
      { color: 0xff_ff_ff, intensity: 2.4, direction: [1.4, 0.8, -1.5] },
    ],
  },
} satisfies Record<ModelLight, ModelLightRig>;

/** How far a light's room is blurred before it lights the model. */
export const MODEL_ENVIRONMENT_BLUR = 0.04;

/** A light's room: the radius of its walls, and how far in its panels hang. */
export const MODEL_ENVIRONMENT_ROOM = {
  radius: 12,
  panelDistance: 10,
} satisfies { radius: number; panelDistance: number };

/**
 * Clay's details (`createClayDetailPasses`). Cavity is Blender Workbench's
 * screen-space curvature: `cavity` scales it, and the two controls soft clamp
 * ridges and valleys (larger is gentler). Occlusion is three's GTAO: how far
 * it darkens a crease (0 none, 1 all of it) and its radius in the normalized
 * model's units (its longest side is 1). The curvature's step is in pixels of
 * a frame `referencePx` tall, scaled with the frame.
 */
export const MODEL_CLAY_DETAIL = {
  cavity: 0.9,
  ridgeControl: 1,
  valleyControl: 1,
  occlusion: 0.8,
  occlusionRadius: 0.1,
  referencePx: 480,
} satisfies Record<string, number>;

/** A burst of wheel turns is one gesture once it has been quiet this long. */
export const MODEL_WHEEL_SETTLE_MS = 300;

/** Lens change per wheel delta unit, as an exponent: a turn of the wheel scales the focal length. */
export const MODEL_WHEEL_RATE = 0.0015;

/** The stage is a square: a model has no shape of its own to fit. */
export const MODEL_STAGE_SIZE = { width: 1, height: 1 } as const;

/**
 * The live view's floor, in the normalized model's units (its longest side is
 * 1): grid cells, how far the grid reaches from the model's center, the radius
 * it stays solid within before fading out to nothing at `extent`, and how
 * strong the grid and the two axis lines are where solid. The floor sits
 * `drop` below the model's lowest point, so a flat base does not flicker
 * through it. The live view only: the View is drawn without it.
 */
export const MODEL_FLOOR = {
  cell: 0.25,
  extent: 3,
  solidRadius: 1.5,
  /** Pieces each grid line is cut into, so its fade can follow the distance. */
  segments: 48,
  gridAlpha: 1,
  axisAlpha: 1,
  drop: 0.002,
} as const;

/** At this elevation or steeper the readout names the view Top or Bottom. */
export const MODEL_VIEW_TOP_LABEL_ELEVATION = 60;
