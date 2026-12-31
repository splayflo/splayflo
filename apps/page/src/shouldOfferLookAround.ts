/**
 * True when the page offers "Tap to look around": a device that can look
 * around, and no reduced motion, under which the room stays still and the
 * tap would promise nothing.
 */
export function shouldOfferLookAround(
  canLook: boolean,
  reducedMotion: boolean
): boolean {
  return canLook && !reducedMotion;
}
