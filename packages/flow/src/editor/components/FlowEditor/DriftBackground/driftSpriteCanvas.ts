import { type DriftFleck, driftFleckSprite } from "@splayflo/uikit";

const drawn = new WeakMap<
  DriftFleck,
  { scale: number; canvas: HTMLCanvasElement }
>();

/**
 * A fleck's sprite at `scale` device px per CSS px, drawn the first time the
 * fleck comes into view and kept for the page. A first view draws a few
 * hundred at about 0.1 ms each; a pan uncovers only a handful per frame.
 */
export function driftSpriteCanvas(
  fleck: DriftFleck,
  scale: number
): HTMLCanvasElement | null {
  const known = drawn.get(fleck);
  if (known && known.scale === scale) {
    return known.canvas;
  }
  const sprite = driftFleckSprite(fleck, scale);
  const canvas = document.createElement("canvas");
  canvas.width = sprite.size;
  canvas.height = sprite.size;
  const context = canvas.getContext("2d");
  if (!context) {
    return null;
  }
  context.putImageData(
    new ImageData(sprite.pixels, sprite.size, sprite.size),
    0,
    0
  );
  drawn.set(fleck, { scale, canvas });
  return canvas;
}
