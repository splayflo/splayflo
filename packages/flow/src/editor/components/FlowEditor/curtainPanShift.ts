/**
 * How far left, in screen pixels, the canvas pans so a card that just became
 * active clears the panel: its right edge `margin` inside the canvas's final
 * width, but never so far that its left edge passes `margin` from the
 * canvas's left edge (a card wider than the room keeps its left edge in
 * view). 0 when the card is already clear.
 */
export function curtainPanShift({
  left,
  right,
  finalWidth,
  margin,
}: {
  /** The card's left edge on screen, from the canvas's left edge. */
  left: number;
  /** The card's right edge on screen. */
  right: number;
  /** The canvas's width once the panel is open. */
  finalWidth: number;
  margin: number;
}): number {
  const overflow = right - (finalWidth - margin);
  if (overflow <= 0) {
    return 0;
  }
  return Math.max(0, Math.min(overflow, left - margin));
}
