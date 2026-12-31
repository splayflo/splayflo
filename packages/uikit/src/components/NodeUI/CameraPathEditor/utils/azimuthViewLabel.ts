const DEGREES_PER_TURN = 360;

/**
 * Which side of the subject the camera sees from `azimuth`. Left and right
 * are left out on purpose: fal does not say which way positive azimuth turns.
 */
export function azimuthViewLabel(azimuth: number): string {
  const angle =
    ((azimuth % DEGREES_PER_TURN) + DEGREES_PER_TURN) % DEGREES_PER_TURN;
  const fromFront = Math.min(angle, DEGREES_PER_TURN - angle);
  if (fromFront <= 22.5) {
    return "Front view";
  }
  if (fromFront < 67.5) {
    return "Three-quarter view";
  }
  if (fromFront <= 112.5) {
    return "Side view";
  }
  if (fromFront < 157.5) {
    return "Rear three-quarter view";
  }
  return "Back view";
}
