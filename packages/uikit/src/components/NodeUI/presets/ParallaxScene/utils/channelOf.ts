/** One channel of RGBA pixels: 0 red, 1 green, 2 blue, 3 alpha. */
export function channelOf(
  rgba: ArrayLike<number>,
  channel: 0 | 1 | 2 | 3
): Uint8ClampedArray {
  const values = new Uint8ClampedArray(Math.floor(rgba.length / 4));
  for (let index = 0; index < values.length; index++) {
    values[index] = rgba[index * 4 + channel] ?? 0;
  }
  return values;
}
