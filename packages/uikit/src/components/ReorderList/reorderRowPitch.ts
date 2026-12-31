/** What one row's geometry says about the drag that grabbed it. */
export type ReorderRowMetrics = {
  /** Screen pixels from one row's top edge to the next row's top edge. */
  pitch: number;
  /**
   * Screen pixels per local pixel: the canvas zoom, read off the row itself.
   * The pointer moves in screen pixels and a transform moves the row in local
   * ones, so a row that is to follow the pointer divides by this.
   */
  scale: number;
};

/**
 * Measure the row a drag has grabbed.
 *
 * A drag converts pointer travel into ranks, so it needs the pitch, not the
 * row's own height: the rows sit in a `gap-1` column, so the height is one gap
 * short of the distance the pointer covers between two ranks, and stepping by
 * the height reorders the list about a fifth faster than the pointer moves.
 *
 * `offsetTop` reports the layout position and ignores the transform `motion`
 * puts on a row while it springs into its new rank, so a grab during an
 * animation measures the same pitch as a grab at rest. The canvas draws the row
 * at the viewport's zoom while `clientY` stays in screen pixels, so the layout
 * pitch is scaled by the factor the row itself is drawn at.
 *
 * One row alone cannot be reordered, so its pitch only has to be non-zero.
 */
export function reorderRowPitch(row: HTMLElement): ReorderRowMetrics {
  const drawnHeight = row.getBoundingClientRect().height;
  const sibling = row.nextElementSibling ?? row.previousElementSibling;
  if (row.offsetHeight === 0) {
    return { pitch: drawnHeight, scale: 1 };
  }
  const scale = drawnHeight / row.offsetHeight;
  if (!(sibling instanceof HTMLElement)) {
    return { pitch: drawnHeight, scale };
  }
  return {
    pitch: Math.abs(sibling.offsetTop - row.offsetTop) * scale,
    scale,
  };
}
