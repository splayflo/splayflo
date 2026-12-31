type Viewport = { x: number; y: number; zoom: number };
type Size = { width: number; height: number };
type Rect = { x: number; y: number; width: number; height: number };

/**
 * One axis of the pan: where the screen's near edge should sit in flow space,
 * moved as little as shows the span `[start, end]` with `margin` beside it.
 * A span longer than the screen shows its start.
 */
function panAxis(
  near: number,
  extent: number,
  start: number,
  end: number,
  margin: number
): number {
  if (start >= near && end <= near + extent) {
    return near;
  }
  if (start < near || end - start + 2 * margin > extent) {
    return start - margin;
  }
  return end + margin - extent;
}

/**
 * The viewport that shows `rect` (flow coordinates) on a screen of `screen`
 * pixels, panned as little as it takes and keeping the zoom, with `margin`
 * screen pixels between the box and the edge it was brought to; null when the
 * box is already on screen, or when the screen has no size yet.
 */
export function viewportShowingRect(
  viewport: Viewport,
  screen: Size,
  rect: Rect,
  margin: number
): Viewport | null {
  if (screen.width <= 0 || screen.height <= 0) {
    return null;
  }
  const { zoom } = viewport;
  const left = -viewport.x / zoom;
  const top = -viewport.y / zoom;
  const width = screen.width / zoom;
  const height = screen.height / zoom;
  const nextLeft = panAxis(
    left,
    width,
    rect.x,
    rect.x + rect.width,
    margin / zoom
  );
  const nextTop = panAxis(
    top,
    height,
    rect.y,
    rect.y + rect.height,
    margin / zoom
  );
  if (nextLeft === left && nextTop === top) {
    return null;
  }
  return {
    x: nextLeft === left ? viewport.x : -nextLeft * zoom,
    y: nextTop === top ? viewport.y : -nextTop * zoom,
    zoom,
  };
}
