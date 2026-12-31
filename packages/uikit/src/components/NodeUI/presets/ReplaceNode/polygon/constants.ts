export const TOUCH = "touch";
export const VERTEX = "vertex";
export const EDGE = "edge";
export const NO_TARGET = "none";
export const MOVE = "move";
export const ALT = "Alt";
export const PREVIOUS_POINT = "[";
export const NEXT_POINT = "]";

export const TOP = "top";
export const BOTTOM = "bottom";
export const LEFT = "left";
export const CENTER = "center";
export const START = "start";
export const AXIS_X = "x";

export const RESIZE_HANDLES = [
  { id: "nw", label: "top left", x: 0, y: 0, cursor: "nwse-resize" },
  { id: "n", label: "top", x: 0.5, y: 0, cursor: "ns-resize" },
  { id: "ne", label: "top right", x: 1, y: 0, cursor: "nesw-resize" },
  { id: "e", label: "right", x: 1, y: 0.5, cursor: "ew-resize" },
  { id: "se", label: "bottom right", x: 1, y: 1, cursor: "nwse-resize" },
  { id: "s", label: "bottom", x: 0.5, y: 1, cursor: "ns-resize" },
  { id: "sw", label: "bottom left", x: 0, y: 1, cursor: "nesw-resize" },
  { id: "w", label: "left", x: 0, y: 0.5, cursor: "ew-resize" },
] satisfies readonly {
  id: string;
  label: string;
  x: number;
  y: number;
  cursor: string;
}[];

export const RESIZE_MODE = "resize";
export const ANIMATION_RUNNING = "running";
