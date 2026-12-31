export function ghostPopGeometry(rect: {
  left: number;
  top: number;
  width: number;
  height: number;
}): {
  center: { x: number; y: number };
  size: { w: number; h: number };
} {
  return {
    center: {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    },
    size: { w: rect.width, h: rect.height },
  };
}
