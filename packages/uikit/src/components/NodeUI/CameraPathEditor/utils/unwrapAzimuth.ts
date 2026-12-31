const DEGREES_PER_TURN = 360;

/**
 * `azimuth` plus the whole turns that bring it nearest `reference`. A drag
 * that crosses behind the subject keeps turning instead of jumping back a
 * turn, which is what lets a path carry fal's signed full turns.
 */
export function unwrapAzimuth(azimuth: number, reference: number): number {
  const turns = Math.round((reference - azimuth) / DEGREES_PER_TURN);
  return azimuth + turns * DEGREES_PER_TURN;
}
