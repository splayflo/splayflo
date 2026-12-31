import { NODE_SOCKET_SEAT_PX } from "@/components/NodeUI/Node/Node.tokens";

/**
 * Distance from a frame's edge to its members, on the sides and the bottom.
 *
 * Well over twice the node card's own 16px corner rule, deliberately: a frame is a
 * container, and one that stops a card-padding away from its contents reads as
 * shrink-wrap rather than as a room the cards sit in. Members keep their own
 * drop shadow, which eats visually into a tight gap, and the gap is read at
 * canvas zoom — often well under 1:1 — so it has to be generous at 1:1 to
 * survive being scaled down.
 *
 * It is also measured to the card's box, and a card's sockets hang outside that
 * box: roughly 10px of the nominal gap is spent before the eye sees any gap at
 * all on a side that carries one.
 * Keep this a complete literal so Tailwind can detect the class.
 */
export const GROUP_MEMBER_INSET_PX = 40;
/** Keep this a complete literal so Tailwind can detect and generate the class. */
export const GROUP_MEMBER_INSET_CLASS = "p-10";

/**
 * Height of the title band: the card header, exactly. 16 + a 36px two-line
 * title block + 16.
 *
 * The block is the card's, unchanged — name line, then the caption line holding
 * the kind at rest and the key hint while renaming — because a frame is renamed
 * by the same mechanic as a card and must not change height doing it. The
 * insets are the card's too (`NODE_SHELL_PAD_Y_CLASS` / `NODE_BODY_PAD_X_CLASS`),
 * so every control in the band sits 16px from both frame edges that meet at its
 * corner. The band is chrome and takes the card's 16; members are content and
 * take the looser `GROUP_MEMBER_INSET_PX`.
 */
export const GROUP_TITLE_BAND_PX = 68;
/** Keep this a complete literal so Tailwind can detect and generate the class. */
export const GROUP_TITLE_BAND_CLASS = "h-17";

/**
 * Width of the resize hit strip on each of the frame's four edges, centred on
 * the edge itself — so half of it reaches outside the frame and half inside.
 *
 * These strips live inside the canvas transform, so they shrink with the zoom:
 * the vendor's ~1px line and even a 10px override collapse to two or three
 * screen pixels on a zoomed-out canvas, which is why the frame read as not
 * resizable at all. The pointer landed on the move ring just inside instead and
 * dragged the whole group.
 */
export const GROUP_RESIZE_STRIP_PX = 16;

/**
 * The move-grab ring: press here and the whole group travels.
 *
 * It is seated *inside* the resize strip rather than starting at the frame's
 * edge, so the two never compete for the same pixel — the outer band resizes,
 * the ring moves. Its outer edge stays inside `GROUP_MEMBER_INSET_PX` so a
 * member seated at that inset is never covered by it.
 */
export const GROUP_BORDER_RING_INSET_PX = GROUP_RESIZE_STRIP_PX / 2;
export const GROUP_BORDER_RING_PX = 12;
/** Keep these complete literals so Tailwind can detect and generate them. */
export const GROUP_BORDER_RING_CLASS = "inset-2 border-[0.75rem]";

/**
 * How far a group socket's seat hangs past the box's right edge: half the
 * seat, because the socket is centred on the edge. The temporary group draws
 * inside an SVG `foreignObject`, and browsers clip a `foreignObject` to its
 * own bounds, so the overlay makes both this much wider than the box.
 */
export const GROUP_SOCKET_OVERHANG_PX = NODE_SOCKET_SEAT_PX / 2;
/** Right padding equal to `GROUP_SOCKET_OVERHANG_PX`. Complete literal for Tailwind. */
export const GROUP_SOCKET_OVERHANG_PAD_CLASS = "pr-[1.0625rem]";

/**
 * How far the group socket sits outside the box's padding edge. An absolute
 * child is placed against the padding box, which starts inside the 1px border;
 * half a pixel further puts the socket's centre on the middle of the border
 * line. `groupSocketPoint` reads the same number, so the drag starts where the
 * socket is drawn.
 */
export const GROUP_SOCKET_RIM_OFFSET_PX = 0.5;
/** Complete literal for Tailwind. Kept equal to `GROUP_SOCKET_RIM_OFFSET_PX`. */
export const GROUP_SOCKET_RIM_CLASS = "right-[-0.5px]";
