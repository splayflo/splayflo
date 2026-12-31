import {
  ARROW_HEAD_FACTOR,
  FONT_FAMILY,
  LINE_WIDTH_PX,
  PALETTE_HEX,
  TEXT_LINE_HEIGHT,
  TEXT_SIZE_PX,
} from "@/components/Compositor/constants";
import type { CompositionMark } from "@/components/Compositor/types";

type Placement = {
  x: number;
  y: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
  visible: boolean;
};

type Stroked = {
  stroke: string;
  strokeWidth: number;
  hitStrokeWidth: number;
};

export type MarkNodeConfig =
  | {
      shape: "arrow";
      config: Placement &
        Stroked & {
          points: number[];
          fill: string;
          pointerLength: number;
          pointerWidth: number;
          lineCap: "round";
          lineJoin: "round";
        };
    }
  | {
      shape: "rect";
      config: Placement &
        Stroked & {
          width: number;
          height: number;
          offsetX: number;
          offsetY: number;
        };
    }
  | {
      shape: "ellipse";
      config: Placement & Stroked & { radiusX: number; radiusY: number };
    }
  | {
      shape: "text";
      config: Placement & {
        text: string;
        fontFamily: string;
        fontSize: number;
        lineHeight: number;
        fill: string;
      };
    }
  | {
      shape: "line";
      config: Placement &
        Stroked & { points: number[]; lineCap: "round"; lineJoin: "round" };
    };

/** `minHitWidth`: the stage passes a screen-constant width in frame units; the renderer passes 0. */
export function markNodeConfig(
  mark: CompositionMark,
  minHitWidth = 0
): MarkNodeConfig {
  const colour = PALETTE_HEX[mark.color];
  const width = LINE_WIDTH_PX[mark.lineWidth];
  const stroked = {
    stroke: colour,
    strokeWidth: width,
    hitStrokeWidth: Math.max(width, minHitWidth),
  };
  const origin = { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1 };
  const visible = !mark.hidden;
  switch (mark.kind) {
    case "arrow":
      return {
        shape: "arrow",
        config: {
          ...origin,
          ...stroked,
          visible,
          points: [mark.from.x, mark.from.y, mark.to.x, mark.to.y],
          fill: colour,
          pointerLength: width * ARROW_HEAD_FACTOR,
          pointerWidth: width * ARROW_HEAD_FACTOR,
          lineCap: "round",
          lineJoin: "round",
        },
      };
    case "stroke":
      return {
        shape: "line",
        config: {
          ...origin,
          ...stroked,
          visible,
          points: [...mark.points],
          lineCap: "round",
          lineJoin: "round",
        },
      };
    case "rect":
      return {
        shape: "rect",
        config: {
          ...stroked,
          visible,
          x: mark.x,
          y: mark.y,
          rotation: mark.rotation,
          scaleX: 1,
          scaleY: 1,
          width: mark.width,
          height: mark.height,
          offsetX: mark.width / 2,
          offsetY: mark.height / 2,
        },
      };
    case "ellipse":
      return {
        shape: "ellipse",
        config: {
          ...stroked,
          visible,
          x: mark.x,
          y: mark.y,
          rotation: mark.rotation,
          scaleX: 1,
          scaleY: 1,
          radiusX: mark.width / 2,
          radiusY: mark.height / 2,
        },
      };
    default:
      return {
        shape: "text",
        config: {
          visible,
          x: mark.x,
          y: mark.y,
          rotation: mark.rotation,
          scaleX: 1,
          scaleY: 1,
          text: mark.text,
          fontFamily: FONT_FAMILY,
          fontSize: TEXT_SIZE_PX[mark.size],
          lineHeight: TEXT_LINE_HEIGHT,
          fill: colour,
        },
      };
  }
}
