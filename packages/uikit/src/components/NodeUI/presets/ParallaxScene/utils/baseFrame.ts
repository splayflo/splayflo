import type { ParallaxSize } from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";

/** The largest rectangle with the output's aspect that fits inside the stack, in stack pixels: the frame at zoom 1. */
export function baseFrame(
  stack: ParallaxSize,
  output: ParallaxSize
): ParallaxSize {
  const aspect = output.width / output.height;
  return stack.width / stack.height > aspect
    ? { width: stack.height * aspect, height: stack.height }
    : { width: stack.width, height: stack.width / aspect };
}
