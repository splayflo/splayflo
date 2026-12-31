export function computePull(
  distance: number,
  opts: {
    radius: number;
    curve: number;
    isDragging: boolean;
    hoverStrength: number;
  }
): number {
  const { radius, curve, isDragging, hoverStrength } = opts;
  if (distance >= radius) {
    return 0;
  }
  const proximity = 1 - distance / radius; // 0 at edge, 1 at center
  const shaped = proximity ** curve;
  return isDragging ? shaped : shaped * hoverStrength;
}
