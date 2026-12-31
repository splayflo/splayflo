import {
  Check,
  Circle,
  CircleAlert,
  CircleDot,
  Loader,
  RotateCw,
} from "@/icons";
import type { NodeState } from "./Node.types";

/** Height (px) of a standard single-line control. Socket Y = control top + this ÷ 2. */
export const SINGLE_LINE_CONTROL_PX = 40;

/** Shared React Flow handle seat: 34px square, larger than the visible socket. */
export const NODE_SOCKET_SEAT_PX = 34;
/** Keep this a complete literal so Tailwind can detect and generate the class. */
export const NODE_SOCKET_SEAT_CLASS = "size-[2.125rem]";

/** Horizontal inset (px) of every shared node shell region (header/section/footer). */
export const NODE_BODY_PAD_X_PX = 16;
/** Keep this a complete literal so Tailwind can detect and generate the class. */
export const NODE_BODY_PAD_X_CLASS = "px-4";

/** Vertical inset (px), top and bottom, of a NodeSection. */
export const NODE_SECTION_PAD_Y_PX = 12;
/** Keep this a complete literal so Tailwind can detect and generate the class. */
export const NODE_SECTION_PAD_Y_CLASS = "py-3";

/** Gap (px) between a NodeSection's stacked rows (e.g. a preview and the output row beneath it). */
export const NODE_SECTION_GAP_PX = 14;
/** Keep this a complete literal so Tailwind can detect and generate the class. */
export const NODE_SECTION_GAP_CLASS = "gap-3.5";

/**
 * Vertical inset of the header and footer rules. Matches NODE_BODY_PAD_X_PX so
 * their controls sit in an even gap — the close button's hover box and the Run
 * button otherwise read as pushed against the card's edge, 10-12px out
 * vertically against 16px horizontally.
 * Keep this a complete literal so Tailwind can detect and generate the class.
 */
export const NODE_SHELL_PAD_Y_CLASS = "py-4";

/**
 * Height of every control seated in a header or footer row (buttons, the
 * segmented control, the version picker, the icon actions). One height keeps
 * the row from growing around a taller control, which would push the icon
 * buttons off the even gap above.
 */
export const NODE_SHELL_CONTROL_PX = 28;
/** Keep this a complete literal so Tailwind can detect and generate the class. */
export const NODE_SHELL_CONTROL_SQUARE_CLASS = "size-7";
/**
 * Height-only form of the same 28px, for a shell control that carries a label
 * and so sizes its own width. Keep this a complete literal so Tailwind can
 * detect and generate the class.
 */
export const NODE_SHELL_CONTROL_HEIGHT_CLASS = "h-7";

/**
 * Half the card's 1px crisp border ink. The state ring is `-inset-px border-4`,
 * so only 1px of it shows outside the card box (the rest bleeds under the glass);
 * a socket center at this distance outside the box sits on that stroke's middle.
 */
export const NODE_RIM_HALF_BORDER_PX = 0.5;

/**
 * Socket-seat rim offsets. Both sides use one offset expression so the left and
 * right sockets are mirror images by construction — earlier builds nudged each
 * side by a different fraction of a pixel and drifted apart. Complete literals so
 * Tailwind generates the arbitrary-value classes.
 */
export const NODE_SOCKET_RIM_LEFT_CLASS =
  "left-[calc(var(--node-body-pad-x-neg,-1rem)-0.5px)]";
export const NODE_SOCKET_RIM_RIGHT_CLASS =
  "right-[calc(var(--node-body-pad-x-neg,-1rem)-0.5px)]";

/**
 * Stacking order on the card's edge, back to front: the card's own content,
 * then the resize controls, then the socket seats.
 *
 * All three sit in the card's stacking context — the card root is `isolate`,
 * so nothing inside it can rise above a sibling of the card, and the resize
 * controls therefore have to be inside it too. That is the whole reason
 * `useHoverResizer` renders them as a child of the card rather than beside it.
 *
 * The seat has to outrank the control, never the other way round. Both
 * straddle the same edge ink, and a press on a socket pulls a wire; resizing
 * is what the rest of the edge is for. Raising the controls over the card
 * instead once made every socket unreachable.
 *
 * The numbers exist so the order can be asserted; keep each class a complete
 * literal so Tailwind generates it.
 */
export const NODE_RESIZE_CONTROL_LAYER = 10;
export const NODE_RESIZE_CONTROL_LAYER_CLASS = "z-10";
export const NODE_SOCKET_SEAT_LAYER = 20;
export const NODE_SOCKET_SEAT_LAYER_CLASS = "z-20";

/** Per-state border tint. Reinforces the animated status icon (the primary state signal). */
export const nodeStateBorderClass: Record<NodeState, string> = {
  idle: "border-glass-border/60",
  ready: "border-badge-cyan-border/60",
  running: "border-badge-info-border/60",
  complete: "border-glass-border/60",
  error: "border-badge-danger-border/60",
  dirty: "border-badge-warning-border/60",
};

/**
 * Border for the active card: the one whose panel is open beside the canvas.
 * Idle and completed cards use a neutral active outline. Other states
 * keep their tint at full strength.
 */
export const nodeActiveBorderClass: Record<NodeState, string> = {
  idle: "border-foreground/30",
  ready: "border-badge-cyan-border",
  running: "border-badge-info-border",
  complete: "border-foreground/30",
  error: "border-badge-danger-border",
  dirty: "border-badge-warning-border",
};

/**
 * Ring for a node whose empty output blocked a run (`NodeFlagContext`). Full
 * strength on the solid red step, so it stands apart from an errored node's
 * 60% tint and can be found among many cards.
 */
export const NODE_FLAG_BORDER_CLASS = "border-destructive";

/** Per-state badge colorScheme (maps to Badge's colorScheme prop). */
export const nodeStateBadgeScheme: Record<
  NodeState,
  "neutral" | "info" | "success" | "complete" | "warning" | "danger"
> = {
  idle: "neutral",
  ready: "success",
  running: "info",
  complete: "complete",
  error: "danger",
  dirty: "warning",
};

/** Status shapes stay readable at the node header’s compact size. */
export const nodeStateIcon: Record<NodeState, typeof Circle> = {
  idle: Circle,
  ready: CircleDot,
  running: Loader,
  complete: Check,
  error: CircleAlert,
  dirty: RotateCw,
};

/** Default uppercase word shown in the status badge per state. */
export const nodeStateLabel: Record<NodeState, string> = {
  idle: "Idle",
  ready: "Ready",
  running: "Running",
  complete: "Complete",
  error: "Error",
  dirty: "Stale",
};
