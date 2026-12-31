/**
 * The top view's scale between world meters and the map's box: distance up
 * the box from `bounds.bottom` to `bounds.top`, across from the middle out to
 * `bounds.across`, both in `asinh` meters (log-like far out, linear near
 * zero, so kilometers fit and a camera behind home still draws). `pad`
 * keeps the ends off the box's edges.
 */
export function topViewMap(
  bounds: { bottom: number; top: number; across: number },
  box: { width: number; height: number; pad: number }
): {
  toX: (meters: number) => number;
  toY: (meters: number) => number;
  fromX: (x: number) => number;
  fromY: (y: number) => number;
} {
  const low = Math.asinh(bounds.bottom);
  const span = Math.asinh(bounds.top) - low;
  const tall = box.height - 2 * box.pad;
  const half = box.width / 2 - box.pad;
  const middle = box.width / 2;
  return {
    toX: (meters) => middle + (Math.asinh(meters) / bounds.across) * half,
    toY: (meters) =>
      box.height - box.pad - ((Math.asinh(meters) - low) / span) * tall,
    fromX: (x) => Math.sinh(((x - middle) / half) * bounds.across),
    fromY: (y) => Math.sinh(low + ((box.height - box.pad - y) / tall) * span),
  };
}
