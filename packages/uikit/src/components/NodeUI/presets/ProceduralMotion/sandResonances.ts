// These are calibrated modes of the virtual plate, in ascending pitch order.
export const SAND_RESONANCES = [
  { hz: 110, shape: "Arches" },
  { hz: 165, shape: "Rings" },
  { hz: 220, shape: "Diamonds" },
  { hz: 330, shape: "Crossings" },
  { hz: 440, shape: "Parallel bands" },
];

export function sandModeAt(hz: number) {
  const upper = SAND_RESONANCES.findIndex((mode) => mode.hz >= hz);
  if (upper <= 0) {
    const index = upper === 0 ? 0 : SAND_RESONANCES.length - 1;
    return { left: index, right: index, mix: 0 };
  }
  const lower = upper - 1;
  const mix =
    Math.log(hz / SAND_RESONANCES[lower].hz) /
    Math.log(SAND_RESONANCES[upper].hz / SAND_RESONANCES[lower].hz);
  return { left: lower, right: upper, mix };
}
