type Point = { x: number; y: number };
type Size = { width: number; height: number };

/** Gap kept between the picker and the stage edge, in px. */
export const PICKER_EDGE_MARGIN = 8;

/**
 * Places the node picker's top-left corner so the whole picker stays inside
 * the stage. It opens at the click point when it fits, above the point when
 * there is no room below, and slides left off the right edge.
 *
 * The stage clips with `overflow: hidden`, which still scrolls: a picker
 * hanging past the edge made the browser scroll the stage to show it, and
 * every piece of chrome moved with it until the picker closed.
 */
export function placePicker(point: Point, size: Size, bounds: Size): Point {
  const m = PICKER_EDGE_MARGIN;
  const maxX = bounds.width - size.width - m;
  const maxY = bounds.height - size.height - m;
  const y = point.y > maxY ? point.y - size.height : point.y;
  return {
    x: Math.max(m, Math.min(point.x, maxX)),
    y: Math.max(m, Math.min(y, maxY)),
  };
}
