import type { DepthConvention } from "@splayflo/uikit";
import { DEPTH_CONVENTIONS } from "./constants";

/** The depth map's colours, Spectral unless another known encoding is stored. */
export function readDepthConvention(value: unknown): DepthConvention {
  return (
    DEPTH_CONVENTIONS.find((convention) => convention === value) ??
    "marigold-spectral"
  );
}
