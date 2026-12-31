/**
 * Every `stride`th RGBA pixel of every frame, joined into one image. Choosing
 * a GIF's palette from all pixels of four 360 × 640 frames held the page for
 * 452 ms; every 16th pixel took about 100 ms and picks the same colours.
 */
export function samplePixels(
  frames: readonly Uint8ClampedArray[],
  stride: number
): Uint8ClampedArray {
  const step = Math.max(1, Math.floor(stride));
  const total = frames.reduce(
    (sum, frame) => sum + Math.ceil(frame.length / 4 / step),
    0
  );
  const sampled = new Uint8ClampedArray(total * 4);
  let offset = 0;
  for (const frame of frames) {
    for (let index = 0; index < frame.length; index += 4 * step) {
      sampled.set(frame.subarray(index, index + 4), offset);
      offset += 4;
    }
  }
  return sampled;
}
