export const KEY_ESCAPE = "Escape";
export const REPLACE_TEXT_ONLY_OPTION = "text-only";
export const REPLACE_REFERENCE_OPTION_PREFIX = "reference:";
export const REPLACE_AREA_PREVIEW_LIMIT = 3;
export const KEY_ENTER = "Enter";
export const KEY_SPACE = " ";
export const REGION_DELETE_KEYS = ["Delete", "Backspace"];
export const GRID_TEXTURE = "grid";
export const REGION_MIN_SIZE = 20;
export const REGION_DRAG_THRESHOLD = 3;
export const REGION_LABEL_MAX_CHARS = 48;
export const REGION_CORNERS = [
  { id: "nw", x: 0, y: 0, cursor: "cursor-nwse-resize" },
  { id: "ne", x: 1, y: 0, cursor: "cursor-nesw-resize" },
  { id: "se", x: 1, y: 1, cursor: "cursor-nwse-resize" },
  { id: "sw", x: 0, y: 1, cursor: "cursor-nesw-resize" },
] satisfies readonly {
  id: "nw" | "ne" | "se" | "sw";
  x: number;
  y: number;
  cursor: string;
}[];
export const REGION_KEY_MOVES = [
  { key: "ArrowLeft", x: -1, y: 0 },
  { key: "ArrowRight", x: 1, y: 0 },
  { key: "ArrowUp", x: 0, y: -1 },
  { key: "ArrowDown", x: 0, y: 1 },
];

export const REPLACE_PAIR_GRID_CLASS =
  "grid grid-cols-[minmax(0,1.15fr)_16px_minmax(0,1fr)_112px] items-center gap-2";

export const REPLACE_SOURCE_POP_WIDTH_PX = 960;
export const REPLACE_SOURCE_POP_STACK_WIDTH_PX = 480;
