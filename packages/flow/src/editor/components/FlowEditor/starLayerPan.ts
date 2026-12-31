/**
 * How far a star layer translates for a given canvas translation.
 *
 * This is a **constant fraction per layer**, never the zoom-damped scale from
 * `starLayerScale`. Driving pan from that scale inverts the effect: at zoom 0.5
 * a far layer (`0.5 ** 0.3` = 0.81) out-runs a near one (`0.5 ** 0.75` = 0.59),
 * so the small dim stars sweep past the large bright ones — and at zoom 1 every
 * layer lands on 1.0, erasing the parallax entirely.
 *
 * `depth` is closeness: 0.3 means the layer drifts at 30% of the canvas rate.
 */
export function starLayerPan(translate: number, depth: number): number {
  return translate * depth;
}
