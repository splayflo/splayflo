import type { Matrix3 } from "./types";

/**
 * The phone's rotation as a matrix (W3C DeviceOrientation: Rz(alpha) Rx(beta) Ry(gamma)).
 * Angles jump near upright; the matrix does not, so turns are read from it.
 */
export function rotationMatrix(
  alpha: number | null,
  beta: number | null,
  gamma: number | null
): Matrix3 {
  const r = Math.PI / 180;
  const a = (alpha ?? 0) * r;
  const b = (beta ?? 0) * r;
  const g = (gamma ?? 0) * r;
  const cA = Math.cos(a);
  const sA = Math.sin(a);
  const cB = Math.cos(b);
  const sB = Math.sin(b);
  const cG = Math.cos(g);
  const sG = Math.sin(g);
  return [
    [cA * cG - sA * sB * sG, -cB * sA, cG * sA * sB + cA * sG],
    [cG * sA + cA * sB * sG, cA * cB, sA * sG - cA * cG * sB],
    [-cB * sG, sB, cB * cG],
  ];
}
