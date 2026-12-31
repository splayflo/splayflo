import type { NodeSocketModality } from "@splayflo/uikit";

/**
 * The socket each registry datatype is drawn with: on the node that emits it,
 * and in the hue of every wire that carries it. Nodes and wires both read it
 * here, so a socket cannot claim one datatype while its wires show another.
 * A datatype missing here (an app's own `instrument`, `profile`, …) has no
 * socket of its own and its wires stay neutral.
 */
export const DATATYPE_SOCKETS = {
  markdown: { shape: "circle", subtype: "text" },
  text: { shape: "circle", subtype: "text" },
  json: { shape: "square", subtype: "json" },
  image: { shape: "diamond", subtype: "raster" },
  "image-collection": { shape: "diamond", subtype: "raster" },
  "video-collection": { shape: "diamond", subtype: "video" },
  "prompt-sequence": { shape: "square", subtype: "record" },
  "frame-pairs": { shape: "square", subtype: "record" },
  audio: { shape: "diamond", subtype: "audio" },
  video: { shape: "diamond", subtype: "video" },
  /** A 3D model file: GLB or FBX. */
  model3d: { shape: "diamond", subtype: "mesh" },
  /** A camera move: structured keyframes, not media. */
  cameraPath: { shape: "square", subtype: "record" },
} satisfies Record<string, NodeSocketModality>;

/**
 * The socket of an output that holds nothing yet, or holds a datatype with no
 * socket of its own: a reduce or coalesce before anything reaches it. It
 * claims no datatype, and its wires stay neutral.
 */
export const ANY_DATATYPE_SOCKET = {
  shape: "hexagon",
  subtype: "polymorphic",
} satisfies NodeSocketModality;
