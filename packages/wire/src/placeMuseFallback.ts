type CanvasBox = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  parentId?: string;
};
/** Position a Replace fallback beside its card in root coordinates, clear of all other cards. */
export function placeMuseFallback(
  anchorId: string,
  size: { width: number; height: number },
  nodes: readonly CanvasBox[]
) {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const boxes = nodes.map((node) => {
    let { x, y, parentId } = node;
    const visited = new Set([node.id]);
    while (parentId && !visited.has(parentId)) {
      const parent = byId.get(parentId);
      if (!parent) {
        break;
      }
      visited.add(parentId);
      x += parent.x;
      y += parent.y;
      parentId = parent.parentId;
    }
    return { ...node, x, y };
  });
  const anchor = boxes.find((box) => box.id === anchorId);
  if (!anchor) {
    throw new Error("Replace card is missing from its graph");
  }
  const spot = { x: anchor.x - size.width - 48, y: anchor.y };
  while (
    boxes.some(
      (box) =>
        spot.x < box.x + box.width + 48 &&
        box.x < spot.x + size.width + 48 &&
        spot.y < box.y + box.height + 48 &&
        box.y < spot.y + size.height + 48
    )
  ) {
    spot.y += size.height + 48;
  }
  return spot;
}
