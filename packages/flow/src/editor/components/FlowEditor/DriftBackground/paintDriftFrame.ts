import type { DriftFleck, DriftSpec } from "@splayflo/uikit";
import { starLayerPan } from "@/editor/components/FlowEditor/starLayerPan";
import { starLayerScale } from "@/editor/components/FlowEditor/starLayerScale";
import { driftFleckPlacements } from "./driftFleckPlacements";
import type { DriftTextures } from "./loadDriftTextures";

/** The part of a 2D context a frame uses, so a test can record it. */
export type DriftPaintTarget = {
  fillStyle: CanvasRenderingContext2D["fillStyle"];
  globalAlpha: number;
  globalCompositeOperation: GlobalCompositeOperation;
  setTransform(
    a: number,
    b: number,
    c: number,
    d: number,
    e: number,
    f: number
  ): void;
  fillRect(x: number, y: number, width: number, height: number): void;
  drawImage(
    image: CanvasImageSource,
    x: number,
    y: number,
    width: number,
    height: number
  ): void;
};

/** The canvas viewport (React Flow's transform) and the canvas's CSS size. */
export type DriftView = {
  x: number;
  y: number;
  zoom: number;
  width: number;
  height: number;
  /** Device px per CSS px. */
  pixelRatio: number;
};

export type DriftFrameSources = {
  spec: DriftSpec;
  textures: Pick<DriftTextures, "planes">;
  /** Repeating fills of the mist and detail tiles, made once per context. */
  patterns: { mist: CanvasPattern | string; detail: CanvasPattern | string };
  /** A fleck's sprite, drawn at `pixelRatio` device px per CSS px. */
  sprite: (
    fleck: DriftFleck,
    pixelRatio: number
  ) => (CanvasImageSource & { width: number }) | null;
};

/**
 * One frame of Drift: the mist, its detail over it, then each fleck plane far
 * to near. Every layer pans at its depth's fraction of the canvas and scales
 * by the zoom raised to its depth (`starLayerPan`, `starLayerScale`), so the
 * far mist barely moves and the near flecks move most.
 *
 * Two full-canvas fills and one `drawImage` per fleck in view: no DOM, no
 * React render and no image decode per frame.
 */
export function paintDriftFrame(
  target: DriftPaintTarget,
  { spec, textures, patterns, sprite }: DriftFrameSources,
  view: DriftView
): void {
  const ratio = view.pixelRatio;
  const width = view.width * ratio;
  const height = view.height * ratio;
  const scale = starLayerScale(view.zoom, spec.depth);
  const panX = starLayerPan(view.x, spec.depth) * ratio;
  const panY = starLayerPan(view.y, spec.depth) * ratio;
  fillPattern(target, patterns.mist, {
    texelSize: (ratio * scale * spec.mist.tile) / spec.mist.texels,
    texels: spec.mist.texels,
    panX,
    panY,
    width,
    height,
  });
  fillPattern(target, patterns.detail, {
    texelSize: ratio * scale,
    texels: spec.detail.tile,
    panX,
    panY,
    width,
    height,
  });
  target.setTransform(1, 0, 0, 1, 0, 0);
  // Switched only when a fleck needs another blend: a state change per draw
  // costs more than the draw.
  let blend: GlobalCompositeOperation = "source-over";
  target.globalCompositeOperation = blend;
  for (const { plane, flecks } of textures.planes) {
    const planeScale = starLayerScale(view.zoom, plane.depth);
    target.globalAlpha =
      plane.zoomFade === undefined
        ? 1
        : Math.min(1, planeScale ** plane.zoomFade);
    const placements = driftFleckPlacements(flecks, {
      period: plane.period,
      scale: planeScale,
      offsetX: starLayerPan(view.x, plane.depth),
      offsetY: starLayerPan(view.y, plane.depth),
      width: view.width,
      height: view.height,
    });
    for (const placement of placements) {
      const fleck = flecks[placement.index];
      const image = fleck ? sprite(fleck, ratio) : null;
      if (!image) {
        continue;
      }
      const size = image.width * planeScale;
      if (fleck && fleck.blend !== blend) {
        blend = fleck.blend;
        target.globalCompositeOperation = blend;
      }
      target.drawImage(
        image,
        placement.x * ratio - size / 2,
        placement.y * ratio - size / 2,
        size,
        size
      );
    }
  }
  target.globalCompositeOperation = "source-over";
  target.globalAlpha = 1;
}

/**
 * Fills the canvas with a repeating tile whose texels are `texelSize` device
 * px, shifted by the pan. The shift is taken modulo one tile, so a long pan
 * never grows the numbers the pattern is drawn with.
 */
function fillPattern(
  target: DriftPaintTarget,
  pattern: CanvasPattern | string,
  {
    texelSize,
    texels,
    panX,
    panY,
    width,
    height,
  }: {
    texelSize: number;
    texels: number;
    panX: number;
    panY: number;
    width: number;
    height: number;
  }
) {
  const span = texels * texelSize;
  const x = ((panX % span) + span) % span;
  const y = ((panY % span) + span) % span;
  target.setTransform(texelSize, 0, 0, texelSize, x, y);
  target.fillStyle = pattern;
  target.fillRect(
    -x / texelSize,
    -y / texelSize,
    width / texelSize,
    height / texelSize
  );
}
