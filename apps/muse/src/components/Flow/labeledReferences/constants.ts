export const FRAME_BACKGROUND = "rgb(34, 34, 34)";
export const FRAME_KEYLINE = "rgb(140, 140, 140)";
export const FRAME_TEXT = "#ffffff";
export const LABEL_FONT_FAMILY = '"Google Sans Flex Variable"';
export const LABEL_FONT_WEIGHT = 700;

/** Pictures narrower than this are scaled up to it before framing. */
export const MIN_PICTURE_WIDTH = 1000;

/** Border: `max(BORDER_MIN, floor(w / BORDER_DIVISOR))`. */
export const BORDER_MIN = 24;
export const BORDER_DIVISOR = 45;

/** Bar: `max(BAR_MIN, floor(w / BAR_WIDTH_DIVISOR), floor(sqrt(w × h) / BAR_AREA_DIVISOR))`. */
export const BAR_MIN = 120;
export const BAR_WIDTH_DIVISOR = 8;
export const BAR_AREA_DIVISOR = 6.2;

/** Keyline: `max(KEYLINE_MIN, floor(b / KEYLINE_DIVISOR))`. */
export const KEYLINE_MIN = 3;
export const KEYLINE_DIVISOR = 6;

/** Font size starts at `floor(START × B)` and steps down to `floor(FLOOR × B)`. */
export const FONT_START_FACTOR = 0.6;
export const FONT_FLOOR_FACTOR = 0.45;
export const FONT_STEP_PX = 2;

/** Each step toward a model's size cap shrinks the picture by this factor. */
export const FIT_STEP_FACTOR = 0.99;

/** A label line may take at most this share of the output width. */
export const LINE_MAX_WIDTH_SHARE = 0.85;

/** Baseline-to-baseline advance of a two-line label, times the font size. */
export const LINE_ADVANCE_FACTOR = 1.15;

/** Counts written as words in the roster sentence; larger counts use digits. */
export const COUNT_WORDS = [
  "Zero",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
] satisfies readonly string[];
