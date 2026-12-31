import { PICK } from "./constants";
import type { PixelGrid } from "./types";

const hexByte = (value: number) =>
  Math.round(value).toString(16).padStart(2, "0").toUpperCase();

/** The average color under a point (x and y as 0–1 of the picture), over a
 *  small square so one noisy pixel does not decide it. */
export function sampleImageColor(
  grid: PixelGrid,
  x: number,
  y: number
): string {
  const column = Math.min(
    grid.width - 1,
    Math.max(0, Math.floor(x * grid.width))
  );
  const row = Math.min(
    grid.height - 1,
    Math.max(0, Math.floor(y * grid.height))
  );
  let red = 0;
  let green = 0;
  let blue = 0;
  let count = 0;
  for (let dy = -PICK.sampleRadius; dy <= PICK.sampleRadius; dy++) {
    for (let dx = -PICK.sampleRadius; dx <= PICK.sampleRadius; dx++) {
      const px = column + dx;
      const py = row + dy;
      if (px < 0 || py < 0 || px >= grid.width || py >= grid.height) {
        continue;
      }
      const at = (py * grid.width + px) * 4;
      red += grid.data[at] ?? 0;
      green += grid.data[at + 1] ?? 0;
      blue += grid.data[at + 2] ?? 0;
      count++;
    }
  }
  return `#${hexByte(red / count)}${hexByte(green / count)}${hexByte(blue / count)}`;
}
