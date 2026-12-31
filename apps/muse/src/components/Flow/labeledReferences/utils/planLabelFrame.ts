import {
  BAR_AREA_DIVISOR,
  BAR_MIN,
  BAR_WIDTH_DIVISOR,
  BORDER_DIVISOR,
  BORDER_MIN,
  FIT_STEP_FACTOR,
  FONT_FLOOR_FACTOR,
  FONT_START_FACTOR,
  FONT_STEP_PX,
  KEYLINE_DIVISOR,
  KEYLINE_MIN,
  LINE_ADVANCE_FACTOR,
  LINE_MAX_WIDTH_SHARE,
  MIN_PICTURE_WIDTH,
} from "@/components/Flow/labeledReferences/constants";
import type {
  FrameFit,
  LabelFramePlan,
  LabelFrameRefusal,
  MeasureText,
} from "@/components/Flow/labeledReferences/types";

/** Font sizes to try, largest first: start, start − 2, …, and the floor itself last. */
function candidateSizes(start: number, floor: number): number[] {
  const sizes: number[] = [];
  for (let size = start; size > floor; size -= FONT_STEP_PX) {
    sizes.push(size);
  }
  sizes.push(floor);
  return sizes;
}

/** Split at the space that best balances the two halves' character counts. */
function balancedSplit(label: string): [string, string] | null {
  const words = label.split(" ");
  if (words.length < 2) {
    return null;
  }
  let best: [string, string] | null = null;
  let bestDifference = Number.POSITIVE_INFINITY;
  for (let index = 1; index < words.length; index++) {
    const first = words.slice(0, index).join(" ");
    const second = words.slice(index).join(" ");
    const difference = Math.abs(first.length - second.length);
    if (difference < bestDifference) {
      best = [first, second];
      bestDifference = difference;
    }
  }
  return best;
}

function layoutAt(
  width: number,
  height: number,
  scale: number,
  label: string,
  measure: MeasureText
): LabelFramePlan | LabelFrameRefusal {
  const w = Math.round(width * scale);
  const h = Math.round(height * scale);
  const border = Math.max(BORDER_MIN, Math.floor(w / BORDER_DIVISOR));
  const baseBar = Math.max(
    BAR_MIN,
    Math.floor(w / BAR_WIDTH_DIVISOR),
    Math.floor(Math.sqrt(w * h) / BAR_AREA_DIVISOR)
  );
  const keyline = Math.max(KEYLINE_MIN, Math.floor(border / KEYLINE_DIVISOR));
  const outputWidth = w + 2 * border;
  const maxLineWidth = LINE_MAX_WIDTH_SHARE * outputWidth;
  const sizes = candidateSizes(
    Math.floor(FONT_START_FACTOR * baseBar),
    Math.floor(FONT_FLOOR_FACTOR * baseBar)
  );
  const fits = (texts: readonly string[], size: number) =>
    texts.every((text) => measure(text, size).width <= maxLineWidth);

  const split = balancedSplit(label);
  const layouts: (readonly string[])[] = split ? [[label], split] : [[label]];
  for (const texts of layouts) {
    const fontSize = sizes.find((size) => fits(texts, size));
    if (fontSize === undefined) {
      continue;
    }
    const advance = Math.round(LINE_ADVANCE_FACTOR * fontSize);
    const bar = baseBar + (texts.length - 1) * advance;
    const { capHeight } = measure(texts[0], fontSize);
    const blockHeight = capHeight + (texts.length - 1) * advance;
    const firstBaseline = border + (bar - blockHeight) / 2 + capHeight;
    return {
      scale,
      picture: { x: border, y: bar + border, width: w, height: h },
      output: { width: outputWidth, height: h + bar + 2 * border },
      border,
      bar,
      keyline,
      fontSize,
      lines: texts.map((text, index) => ({
        text,
        x: (outputWidth - measure(text, fontSize).width) / 2,
        baselineY: firstBaseline + index * advance,
      })),
    };
  }
  return { refused: "too-long" };
}

function exceeds(plan: LabelFramePlan, fit: FrameFit | undefined): boolean {
  return (
    (fit?.maxWidth !== undefined && plan.output.width > fit.maxWidth) ||
    (fit?.maxHeight !== undefined && plan.output.height > fit.maxHeight)
  );
}

/**
 * Lays out a labeled reference: the picture (scaled up to 1000 px wide when
 * narrower) in a dark frame with its label on a bar above it. `label` is
 * already `labelText`'s output. With a `fit`, the picture is scaled down
 * until the whole frame is within the model's size cap. A label that does
 * not fit on two lines at the floor size is refused.
 */
export function planLabelFrame(args: {
  width: number;
  height: number;
  label: string;
  measure: MeasureText;
  fit?: FrameFit;
}): LabelFramePlan | LabelFrameRefusal {
  const { width, height, label, measure, fit } = args;
  let scale = width < MIN_PICTURE_WIDTH ? MIN_PICTURE_WIDTH / width : 1;
  let plan = layoutAt(width, height, scale, label, measure);
  // Stops at the cap, or at the smallest frame its label still fits on: a
  // cap no frame can meet is left for the model's own check to refuse.
  while (!("refused" in plan) && exceeds(plan, fit) && plan.picture.width > 1) {
    const smaller = layoutAt(
      width,
      height,
      scale * FIT_STEP_FACTOR,
      label,
      measure
    );
    if ("refused" in smaller) {
      break;
    }
    scale *= FIT_STEP_FACTOR;
    plan = smaller;
  }
  return plan;
}
