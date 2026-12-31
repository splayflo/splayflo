import { POP_HEIGHT_PX, POP_WIDTH_PX } from "./constants";

/**
 * The pop's size: the ghost's own screen size, grown on each axis to `min`
 * (a prompt's 360×230 unless the field asks for another).
 */
export function popTargetSize(
  from: { w: number; h: number },
  min: { w: number; h: number } = { w: POP_WIDTH_PX, h: POP_HEIGHT_PX }
): {
  w: number;
  h: number;
} {
  return {
    w: Math.max(min.w, from.w),
    h: Math.max(min.h, from.h),
  };
}
