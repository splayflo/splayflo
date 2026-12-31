import { cn } from "@/utils/cn";

/**
 * Hidden until the row is hovered, and held at a resting opacity under a coarse
 * pointer, which has no hover to reveal them with. `ReorderList` puts the
 * `group/reorder-row` the hover variants answer to on every row.
 */
const REVEAL_ON_HOVER =
  "opacity-0 transition-opacity focus-visible:opacity-100 group-hover/reorder-row:opacity-100 pointer-coarse:opacity-60";

/**
 * For a list that is the whole content of its panel: the control is always
 * there, quietly, and full strength on hover, so nothing about the list looks
 * undraggable until the pointer arrives.
 */
const MUTED_AT_REST =
  "opacity-50 transition-opacity focus-visible:opacity-100 group-hover/reorder-row:opacity-100";

/**
 * Classes for a control that sits in a row of a `ReorderList` and shows only
 * when the row is hovered: the grip, a detach or hide button.
 *
 * While a row is held the cursor leaves it, so hover may not reveal any
 * control, and passing over the other rows reveals theirs. The held row's
 * controls stay shown and every other row's stay quiet until the drag ends.
 *
 * The quieting rule must skip the held row's own controls. It is a
 * `group-hover` variant, so it outranks a plain `opacity-100` on specificity —
 * applied to the held row it blanked the grip for as long as the pointer was
 * over that row, and restored it the moment a reorder slid the row out from
 * under the pointer. Through a drag that is most frames, and
 * `transition-opacity` turned each flip into a flash.
 */
export function reorderControlClass({
  held,
  dragging,
  rest = "hidden",
}: {
  /** This control's row is the held one. */
  held: boolean;
  /** Some row of the list is held. */
  dragging: boolean;
  /** `hidden` (the nodes' rows) shows the control on hover only; `muted` always. */
  rest?: "hidden" | "muted";
}): string {
  const quiet =
    rest === "muted"
      ? "group-hover/reorder-row:opacity-50"
      : "group-hover/reorder-row:opacity-0";
  return cn(
    rest === "muted" ? MUTED_AT_REST : REVEAL_ON_HOVER,
    dragging && !held && quiet,
    held && "opacity-100"
  );
}
