import type { FoldedSurfacePose } from "@/components/NodeUI/presets/ProceduralMotion/FoldedSurface.types";

/** One open material sheet: a pulled valley, raised shoulder, and returning foreground fold. */
export function foldedSurfacePoint(
  u: number,
  v: number,
  pose: FoldedSurfacePose
): { x: number; y: number; z: number } {
  // Concentrate the sheet's vertices around the pinch instead of spending
  // most of them on broad, nearly planar areas outside the camera.
  const across = (6 * Math.sinh((u - 0.5) * 6)) / Math.sinh(3);
  const along = (v - 0.5) * 11;
  const valleyCenter = 0.16 + Math.tanh((along - 0.4) * 0.7) * 0.34;
  const valley = Math.exp(
    -(((across - valleyCenter) / 0.62) ** 2) - ((along - 0.2) / 3.4) ** 2
  );
  // The raised rear wall must end before the returning foreground; letting
  // it extend down the whole sheet makes it pierce the front fold.
  const upperWall = 0.5 + 0.5 * Math.tanh((along + 0.15) * 2.5);
  const shoulder =
    Math.exp(-(((across - 1.05) / 0.8) ** 2) - ((along - 0.5) / 4.5) ** 2) *
    upperWall;
  const hinge =
    -1.4 - across * 0.45 + 0.5 * Math.exp(-(((across + 0.65) / 1.5) ** 2));
  const distance = hinge - along;
  const gate = Math.max(0, Math.min(1, distance / 0.8));
  const rear = 1 - gate * gate * (3 - 2 * gate);
  const returned =
    Math.exp(-(((distance - 1.7) / 1.3) ** 2)) * gate * gate * (3 - 2 * gate);
  let x = across;
  const y =
    along -
    pose.fold * 1.65 * valley * rear +
    pose.fold * 2.2 * returned +
    pose.wave * 0.4 * Math.sin(across * 1.4 + along * 0.25);
  let z =
    -pose.depth * 5 * valley * rear +
    pose.fold * 4 * shoulder * rear +
    pose.fold * 2.1 * returned;
  const bend = pose.curl * 0.52;
  if (Math.abs(bend) > 0.000_001) {
    x = Math.sin(across * bend) / bend;
    z += (Math.cos(across * bend) - 1) / bend;
  }
  const turn = pose.twist * along * 0.32;
  const c = Math.cos(turn),
    s = Math.sin(turn);
  return { x: x * c + z * s, y, z: z * c - x * s };
}
