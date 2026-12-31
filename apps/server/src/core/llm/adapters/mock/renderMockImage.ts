import { encodePng, type Rgb } from "./encodePng";
import { mockImageSize } from "./mockImageSize";

const DEFAULT_SEED = 1;

/** A flat hue from the seed, kept mid-bright so it reads on either theme. */
function fillFor(seed: number): Rgb {
  const hue = (seed * 47) % 360;
  const sector = Math.floor(hue / 60) % 6;
  const level = [60, 130, 200] satisfies readonly number[];
  const table: readonly Rgb[] = [
    { r: level[2] ?? 200, g: level[0] ?? 60, b: level[1] ?? 130 },
    { r: level[1] ?? 130, g: level[2] ?? 200, b: level[0] ?? 60 },
    { r: level[0] ?? 60, g: level[1] ?? 130, b: level[2] ?? 200 },
    { r: level[2] ?? 200, g: level[1] ?? 130, b: level[0] ?? 60 },
    { r: level[0] ?? 60, g: level[2] ?? 200, b: level[1] ?? 130 },
    { r: level[1] ?? 130, g: level[0] ?? 60, b: level[2] ?? 200 },
  ];
  return table[sector] ?? table[0] ?? { r: 200, g: 60, b: 130 };
}

/** The flat PNG every mock image is: size from the ratio, hue from the seed. */
export function renderMockImage(
  aspectRatio: string | undefined,
  seed: number | undefined,
  dimensions?: { width: number; height: number }
): Uint8Array {
  const { width, height } = dimensions ?? mockImageSize(aspectRatio);
  return encodePng(width, height, fillFor(seed ?? DEFAULT_SEED));
}
