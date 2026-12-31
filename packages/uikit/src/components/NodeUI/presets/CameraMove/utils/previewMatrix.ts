import type { MovePose, PreviewFrame } from "../CameraMove.types";

type Mat3 = [
  [number, number, number],
  [number, number, number],
  [number, number, number],
];

const DEG = Math.PI / 180;
const IDENTITY_MATRIX3D = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

function multiply(a: Mat3, b: Mat3): Mat3 {
  const cell = (row: number, column: number) =>
    a[row][0] * b[0][column] +
    a[row][1] * b[1][column] +
    a[row][2] * b[2][column];
  return [
    [cell(0, 0), cell(0, 1), cell(0, 2)],
    [cell(1, 0), cell(1, 1), cell(1, 2)],
    [cell(2, 0), cell(2, 1), cell(2, 2)],
  ];
}

function transpose(m: Mat3): Mat3 {
  return [
    [m[0][0], m[1][0], m[2][0]],
    [m[0][1], m[1][1], m[2][1]],
    [m[0][2], m[1][2], m[2][2]],
  ];
}

/**
 * The CSS `matrix3d` values (column-major) that draw the start image, laid out
 * at `frame`'s size with its origin at the top left, as a pinhole camera turned
 * to `pose` sees it (spec, "The preview"). At the identity pose the image fills
 * the frame; the lens spans `lensDeg` across the frame's short side; zoom
 * lengthens the focal length. Camera axes: x right, y down, z forward; the
 * camera turns by yaw, then pitch, then roll about its own axes.
 */
export function previewMatrix(
  pose: MovePose,
  frame: PreviewFrame,
  lensDeg: number
): number[] {
  const { width, height } = frame;
  if (width <= 0 || height <= 0) {
    return [...IDENTITY_MATRIX3D];
  }
  const cx = width / 2;
  const cy = height / 2;
  const f = Math.min(width, height) / 2 / Math.tan((lensDeg / 2) * DEG);
  const focalLength = f * pose.zoom;
  const [cy_, sy] = [Math.cos(pose.yaw * DEG), Math.sin(pose.yaw * DEG)];
  const [cp, sp] = [Math.cos(pose.pitch * DEG), Math.sin(pose.pitch * DEG)];
  const [cr, sr] = [Math.cos(pose.roll * DEG), Math.sin(pose.roll * DEG)];
  // Turning right moves forward toward +x; looking up moves it toward -y;
  // rolling clockwise (from behind) moves the camera's up toward +x.
  const yaw: Mat3 = [
    [cy_, 0, sy],
    [0, 1, 0],
    [-sy, 0, cy_],
  ];
  const pitch: Mat3 = [
    [1, 0, 0],
    [0, cp, -sp],
    [0, sp, cp],
  ];
  const roll: Mat3 = [
    [cr, -sr, 0],
    [sr, cr, 0],
    [0, 0, 1],
  ];
  const cameraToWorld = multiply(multiply(yaw, pitch), roll);
  // Image point (u, v) sits at (u - cx, v - cy, f) in front of the camera.
  const layout: Mat3 = [
    [1, 0, -cx],
    [0, 1, -cy],
    [0, 0, f],
  ];
  const lens: Mat3 = [
    [focalLength, 0, cx],
    [0, focalLength, cy],
    [0, 0, 1],
  ];
  const h = multiply(multiply(lens, transpose(cameraToWorld)), layout);
  const k = 1 / f;
  return [
    h[0][0] * k,
    h[1][0] * k,
    0,
    h[2][0] * k,
    h[0][1] * k,
    h[1][1] * k,
    0,
    h[2][1] * k,
    0,
    0,
    1,
    0,
    h[0][2] * k,
    h[1][2] * k,
    0,
    h[2][2] * k,
  ];
}
