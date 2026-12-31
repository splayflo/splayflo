import type { FoldedSurfacePose } from "./FoldedSurface.types";

export const FOLDED_SURFACE_POSE = {
  fold: 0.88,
  curl: 0.08,
  twist: -0.12,
  wave: 0.16,
  depth: 1.25,
  yaw: -6,
  pitch: 4,
  roll: -4,
  zoom: 1,
  panX: 0.15,
  panY: -0.15,
} satisfies FoldedSurfacePose;

export const FOLDED_SURFACE_END_POSE = {
  ...FOLDED_SURFACE_POSE,
  fold: 0.96,
  twist: 0.06,
  yaw: 0,
  roll: 2,
} satisfies FoldedSurfacePose;

export const FOLDED_SURFACE_MESH = {
  widthSegments: 240,
  heightSegments: 320,
};

export const FOLDED_SURFACE_COLORS = {
  cream: "#f4ecda",
  black: "#090908",
  red: "#ff3300",
};
