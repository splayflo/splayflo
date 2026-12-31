import type { GravityParams } from "@/components/NodeUI/SocketGravity/SocketGravity.types";
import { computePull } from "@/components/NodeUI/utils/computePull";

/**
 * How visible the preview wires are (the group wire takes 1 minus this). It
 * uses the distance that decides the snap — to the socket's live position —
 * and scales gravity's pull so it reaches 1 exactly at the snap distance. The
 * raw pull is about 0.13 there, so wires drawn with it would stay faint and
 * then jump. Precondition: `snapDistance < activationRadius`.
 */
export function groupPreviewOpacity(input: {
  distance: number;
  snapped: boolean;
  params: Pick<
    GravityParams,
    "activationRadius" | "snapDistance" | "pullCurve"
  >;
}): number {
  if (input.snapped) {
    return 1;
  }
  const opts = {
    radius: input.params.activationRadius,
    curve: input.params.pullCurve,
    isDragging: true,
    hoverStrength: 1,
  };
  return Math.min(
    1,
    computePull(input.distance, opts) /
      computePull(input.params.snapDistance, opts)
  );
}
