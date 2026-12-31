import type { XYPosition } from "@xyflow/react";

/**
 * A square-ish block of cells starting at `origin`, filled left to right.
 *
 * Square-ish rather than a row so the frame that ends up around the batch is a
 * readable block instead of a letterbox, and so a large import stays inside a
 * viewport rather than running off the side of it.
 *
 * `cell` is a uniform worst-case card box, not a measured card: nodes are laid
 * out before their bytes decode, and a card grows when they land.
 */
export function importGridPositions({
  count,
  origin,
  cell,
  gap,
}: {
  count: number;
  origin: XYPosition;
  cell: { width: number; height: number };
  gap: number;
}): XYPosition[] {
  if (count <= 0) {
    return [];
  }

  const columns = Math.ceil(Math.sqrt(count));
  const positions: XYPosition[] = [];

  for (let index = 0; index < count; index += 1) {
    positions.push({
      x: origin.x + (index % columns) * (cell.width + gap),
      y: origin.y + Math.floor(index / columns) * (cell.height + gap),
    });
  }

  return positions;
}
