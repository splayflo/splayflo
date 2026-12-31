/** What a grab on a row fixed at the moment it started. */
export type ReorderGrab = {
  /** The rank the row was grabbed at. Travel is measured from its slot. */
  grabRank: number;
  /** Screen y of the grab. */
  grabY: number;
  /** Screen pixels from one slot to the next. */
  pitch: number;
  /** Screen pixels per local pixel: the canvas zoom. */
  scale: number;
  /** Rows in the roster. */
  count: number;
};

/**
 * Where to draw the grabbed row, in local pixels from the slot it occupies.
 *
 * `renderedRank` is the rank the row holds in the roster **on screen**, which
 * trails the rank the drag has asked for: `onReorder` only requests a rank, and
 * the row's slot moves one or more frames later, once the edges have changed
 * and the node has re-rendered. Measuring the offset against the requested rank
 * discounted a slot the browser had not moved yet, so the row rendered a whole
 * pitch — or two, over two crossings — away from the pointer until the commit
 * landed, and snapped back when it did.
 *
 * Because the offset always answers the rank on screen, slot plus offset equals
 * the pointer at every frame, whatever the commit does. The clamp is the only
 * thing that breaks that, and it only acts past the ends of the roster.
 */
export function reorderDragOffset(
  grab: ReorderGrab,
  pointerY: number,
  renderedRank: number
): number {
  // Half a pitch past the first and last slots: where a crossing would fire if
  // there were one more row to cross into.
  const low = -((grab.grabRank - 1) * grab.pitch) - grab.pitch / 2;
  const high = (grab.count - grab.grabRank) * grab.pitch + grab.pitch / 2;
  const travel = Math.min(Math.max(pointerY - grab.grabY, low), high);
  const slotTravel = (renderedRank - grab.grabRank) * grab.pitch;
  return (travel - slotTravel) / grab.scale;
}
