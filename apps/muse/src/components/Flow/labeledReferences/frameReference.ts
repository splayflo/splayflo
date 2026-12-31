import { canvasMeasure } from "@/components/Flow/labeledReferences/canvasMeasure";
import {
  FRAME_BACKGROUND,
  FRAME_KEYLINE,
  FRAME_TEXT,
  LABEL_FONT_FAMILY,
  LABEL_FONT_WEIGHT,
  MIN_PICTURE_WIDTH,
} from "@/components/Flow/labeledReferences/constants";
import type {
  FrameFit,
  LabelFramePlan,
  LabelFrameRefusal,
  MeasureText,
} from "@/components/Flow/labeledReferences/types";
import { labelText } from "@/components/Flow/labeledReferences/utils/labelText";
import { planLabelFrame } from "@/components/Flow/labeledReferences/utils/planLabelFrame";

/** The drawing calls a frame needs; both canvas kinds' 2D contexts have them. */
export type FrameContext = Pick<
  CanvasRenderingContext2D,
  | "fillStyle"
  | "font"
  | "textBaseline"
  | "textAlign"
  | "imageSmoothingEnabled"
  | "imageSmoothingQuality"
  | "fillRect"
  | "drawImage"
  | "fillText"
>;

export type FrameCanvas = {
  context: FrameContext;
  /** Answers `null` when the browser cannot encode a canvas this large. */
  toBlob: (type: string, quality: number) => Promise<Blob | null>;
};

export type FrameDeps = {
  decode: (blob: Blob) => Promise<{
    image: CanvasImageSource;
    width: number;
    height: number;
    close?: () => void;
  }>;
  /** Answers `null` when the browser cannot make a canvas this large. */
  makeCanvas: (width: number, height: number) => FrameCanvas | null;
  loadFont: (sizePx: number, text: string) => Promise<void>;
  measure: MeasureText;
};

const ENCODE_QUALITY = 0.9;
const TOO_LARGE = "This picture is too large to label on this device";

function makeOffscreenCanvas(
  width: number,
  height: number
): FrameCanvas | null {
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext("2d");
  if (!context) {
    return null;
  }
  return {
    context,
    toBlob: (type, quality) =>
      canvas.convertToBlob({ type, quality }).catch(() => null),
  };
}

function makeElementCanvas(width: number, height: number): FrameCanvas | null {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) {
    return null;
  }
  return {
    context,
    toBlob: (type, quality) =>
      new Promise((resolve) => canvas.toBlob(resolve, type, quality)),
  };
}

const defaultDeps: FrameDeps = {
  decode: async (blob) => {
    const bitmap = await createImageBitmap(blob);
    return {
      image: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      close: () => bitmap.close(),
    };
  },
  makeCanvas: (width, height) => {
    try {
      return typeof OffscreenCanvas === "undefined"
        ? makeElementCanvas(width, height)
        : makeOffscreenCanvas(width, height);
    } catch {
      return null;
    }
  },
  loadFont: async (sizePx, text) => {
    if (typeof document === "undefined") {
      return;
    }
    await document.fonts.load(
      `${LABEL_FONT_WEIGHT} ${sizePx}px ${LABEL_FONT_FAMILY}`,
      text
    );
  },
  measure: canvasMeasure,
};

function draw(
  context: FrameContext,
  plan: LabelFramePlan,
  image: CanvasImageSource
): void {
  const { border: b, bar: B, keyline: k, picture, output } = plan;
  context.fillStyle = FRAME_BACKGROUND;
  context.fillRect(0, 0, output.width, output.height);
  context.fillStyle = FRAME_KEYLINE;
  context.fillRect(
    b - k,
    B + b - k,
    picture.width + 2 * k,
    picture.height + 2 * k
  );
  // The keyline rect runs under the picture; see-through parts show the frame's gray.
  context.fillStyle = FRAME_BACKGROUND;
  context.fillRect(picture.x, picture.y, picture.width, picture.height);
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(image, picture.x, picture.y, picture.width, picture.height);
  context.fillStyle = FRAME_TEXT;
  context.font = `${LABEL_FONT_WEIGHT} ${plan.fontSize}px ${LABEL_FONT_FAMILY}`;
  context.textAlign = "left";
  context.textBaseline = "alphabetic";
  for (const line of plan.lines) {
    context.fillText(line.text, line.x, line.baselineY);
  }
}

async function encode(canvas: FrameCanvas): Promise<Blob | null> {
  const webp = await canvas.toBlob("image/webp", ENCODE_QUALITY);
  if (!webp || webp.type === "image/webp") {
    return webp;
  }
  // WebKit answers a WebP request with a PNG, which can pass a model's size limit.
  return canvas.toBlob("image/jpeg", ENCODE_QUALITY);
}

/**
 * Draws a picture in a dark frame with its name on a bar above it and
 * encodes it (WebP, else JPEG), within the model's size cap when `fit`
 * names one. When the browser cannot make or encode a
 * canvas that large, retries at half size while the picture stays at least
 * 1000 px wide.
 */
export async function frameReference(
  picture: Blob,
  name: string,
  fit?: FrameFit,
  deps: FrameDeps = defaultDeps
): Promise<{ blob: Blob; width: number; height: number } | LabelFrameRefusal> {
  const label = labelText(name);
  const decoded = await deps.decode(picture);
  try {
    const planAt = (shrink: number) =>
      planLabelFrame({
        width: decoded.width * shrink,
        height: decoded.height * shrink,
        label,
        measure: deps.measure,
        fit,
      });
    const first = planAt(1);
    if ("refused" in first) {
      return first;
    }
    await deps.loadFont(first.fontSize, label);
    for (let shrink = 1; ; shrink /= 2) {
      const plan = planAt(shrink);
      if ("refused" in plan) {
        return plan;
      }
      const canvas = deps.makeCanvas(plan.output.width, plan.output.height);
      if (canvas) {
        draw(canvas.context, plan, decoded.image);
        const blob = await encode(canvas);
        if (blob) {
          return { blob, width: plan.output.width, height: plan.output.height };
        }
      }
      if (decoded.width * shrink * 0.5 < MIN_PICTURE_WIDTH) {
        throw new Error(TOO_LARGE);
      }
    }
  } finally {
    decoded.close?.();
  }
}
