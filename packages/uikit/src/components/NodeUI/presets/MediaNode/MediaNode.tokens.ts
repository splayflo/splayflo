import {
  NODE_SECTION_GAP_PX,
  NODE_SECTION_PAD_Y_PX,
  SINGLE_LINE_CONTROL_PX,
} from "../../Node/Node.tokens";
import { GROUP_TITLE_BAND_PX } from "../../NodeFrame/NodeFrame.tokens";

/** Card width. Image and video width and grid pitch for mixed imports. */
export const MEDIA_NODE_WIDTH_PX = 384;
/** Keep this a complete literal so Tailwind can detect and generate the class. */
export const MEDIA_NODE_WIDTH_CLASS = "w-96";

/** Tallest the visual preview is allowed to render while the card hugs. */
export const MEDIA_NODE_PREVIEW_MAX_PX = 480;
/** Keep this a complete literal so Tailwind can detect and generate the class. */
export const MEDIA_NODE_PREVIEW_MAX_CLASS = "max-h-120";

/** Shortest the dropzone is ever drawn: the empty card's zone height. */
export const MEDIA_NODE_ZONE_MIN_PX = 128;
/** Keep this a complete literal so Tailwind can detect and generate the class. */
export const MEDIA_NODE_ZONE_MIN_CLASS = "min-h-32";

/**
 * The conventional stack for audio and unfilled cards. Ready visual previews only
 * need the header because the socket and details overlap the preview.
 *
 *   header            GROUP_TITLE_BAND_PX      — the card header, exactly
 *   section padding   NODE_SECTION_PAD_Y_PX×2  — NodeSection's own top + bottom inset
 *   section gap       NODE_SECTION_GAP_PX      — between the preview and the row below it
 *   output row        SINGLE_LINE_CONTROL_PX   — `MediaFlowNode` always renders a
 *                                                 `Node.OutputRow` as `MediaNode`'s children
 *
 * `GROUP_TITLE_BAND_PX` is the card header exactly (see its own comment), so
 * the header term is borrowed rather than remeasured. Every other term is a
 * named token from `Node.tokens` — no bare numbers — so a retuned section
 * padding, gap, or row height carries through to every card height below.
 */
export const MEDIA_NODE_CHROME_HEIGHT_PX =
  GROUP_TITLE_BAND_PX +
  NODE_SECTION_PAD_Y_PX * 2 +
  NODE_SECTION_GAP_PX +
  SINGLE_LINE_CONTROL_PX;

/**
 * Bounds of a hand resize.
 *
 * The width bounds are the viewer's, because the gesture is the same one: a
 * media card and a viewer card hold the same pictures, and a reader who has
 * learned how wide one of them goes should not find the other stopping
 * somewhere else.
 *
 * Audio and unfilled cards need the full stack plus the empty zone.
 * Visuals only need the header and their own preview minimum.
 *
 * The classes below carry the same limits to CSS, so a card dragged to its
 * bound is also drawn at it. Keep each a complete literal so Tailwind can
 * detect and generate it; the token test checks that they agree with the
 * numbers.
 */
export const MEDIA_NODE_RESIZE_MIN_WIDTH_PX = 256;
export const MEDIA_NODE_RESIZE_MIN_HEIGHT_PX =
  MEDIA_NODE_CHROME_HEIGHT_PX + MEDIA_NODE_ZONE_MIN_PX;
export const MEDIA_NODE_RESIZE_MAX_WIDTH_PX = 720;
export const MEDIA_NODE_RESIZE_MAX_HEIGHT_PX = 640;
export const MEDIA_NODE_RESIZE_MIN_WIDTH_CLASS = "min-w-64";
export const MEDIA_NODE_RESIZE_MIN_HEIGHT_CLASS = "min-h-[17.125rem]";
export const MEDIA_NODE_RESIZE_MAX_WIDTH_CLASS = "max-w-180";
export const MEDIA_NODE_RESIZE_MAX_HEIGHT_CLASS = "max-h-160";

/** The output row floats over the preview. Only the header and rule add height. */
export const MEDIA_NODE_HEADER_PX = GROUP_TITLE_BAND_PX + 1;
export const MEDIA_NODE_IMAGE_MIN_PX = 96;
export const MEDIA_NODE_MAX_CARD_HEIGHT_PX =
  MEDIA_NODE_HEADER_PX + MEDIA_NODE_PREVIEW_MAX_PX;
