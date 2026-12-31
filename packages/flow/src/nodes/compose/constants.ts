import type { ComposeNodeState } from "./types";

/**
 * Bump when drawing changes what the same scene renders, so every stored render reads "out of date".
 * 2: tags draw where an arrow or a stroke enters the frame, and a mark only touching the frame's edge is no longer tagged.
 */
export const COMPOSE_RENDER_VERSION = 2;

/** The scene’s undo history uses the key `<node id>:scene`. */
export const COMPOSE_SCENE_OBJECT = "scene";

/** The edge data key holding a wire's layer settings. */
export const COMPOSE_LAYER_KEY = "composeLayer";

/**
 * The edge data key holding the picture a wire pulled from its source. Compose
 * renders it, not the source's current picture, so an upstream change reaches
 * Compose only when the person pulls it.
 */
export const COMPOSE_SOURCE_KEY = "composeSource";

/** The scene fields node data holds. The person sets them, so undo restores them. */
export const COMPOSE_SCENE_KEYS = [
  "frame",
  "background",
  "marks",
  "tagsShown",
  "sceneNote",
] as const satisfies readonly (keyof ComposeNodeState)[];

/** The names of Compose's three outputs, on its card and on every input fed by one. */
export const COMPOSE_OUTPUT_LABELS = {
  image: "Composited image",
  clean: "Original image",
  directions: "Directions",
} satisfies Record<"image" | "clean" | "directions", string>;

export const COMPOSE_HINT =
  "Lays the wired images out in one frame, with marks and notes for a model.";

/** The card's line while no render is stored. */
export const COMPOSE_NOT_RENDERED = "Not rendered yet";

/** The empty stage's line; the Inputs row's hint says what to wire. */
export const COMPOSE_NOTHING_WIRED = "Nothing wired yet";

export const COMPOSE_UNREADABLE_TEXT = "This composition could not be read.";

export const COMPOSE_SETTINGS_UNREADABLE_ISSUE =
  "Its settings could not be read; it is at its starting place.";
