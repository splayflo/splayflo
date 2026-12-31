import {
  FONT_FAMILY,
  PALETTE_HEX,
  TAG_DIAMETER,
  TAG_FONT_SIZE,
  TAG_INK_HEX,
} from "@/components/Compositor/constants";
import type { CompositionMark, FrameSize } from "@/components/Compositor/types";
import { tagCentre } from "./tagCentre";

export type TagNodeConfig = {
  x: number;
  y: number;
  radius: number;
  fill: string;
  ink: string;
  text: string;
  fontSize: number;
  fontFamily: string;
};

export function tagNodeConfig(
  mark: CompositionMark,
  number: number,
  frame: FrameSize
): TagNodeConfig {
  return {
    ...tagCentre(mark, frame),
    radius: TAG_DIAMETER / 2,
    fill: PALETTE_HEX[mark.color],
    ink: TAG_INK_HEX[mark.color],
    text: String(number),
    fontSize: TAG_FONT_SIZE,
    fontFamily: FONT_FAMILY,
  };
}
