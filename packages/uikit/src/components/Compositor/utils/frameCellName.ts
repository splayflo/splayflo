import { CELL_NAMES } from "@/components/Compositor/constants";
import type {
  CompositionPoint,
  FrameSize,
} from "@/components/Compositor/types";

/** Columns [0, W/3), [W/3, 2W/3), [2W/3, W]; rows the same. Outside → nearest cell. */
export function frameCellName(
  point: CompositionPoint,
  frame: FrameSize
): string {
  const column =
    point.x >= (2 * frame.width) / 3 ? 2 : point.x >= frame.width / 3 ? 1 : 0;
  const row =
    point.y >= (2 * frame.height) / 3 ? 2 : point.y >= frame.height / 3 ? 1 : 0;
  return CELL_NAMES[row]?.[column] ?? "centre";
}
