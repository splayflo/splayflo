export type ColorTone = "shadows" | "midtones" | "highlights";

/** A color in OKLab: lightness 0–1, then the green–red and blue–yellow axes. */
export type Oklab = readonly [number, number, number];

/** Pixels as a canvas hands them over: RGBA bytes, row by row. */
export type PixelGrid = {
  data: Uint8ClampedArray;
  width: number;
  height: number;
};

/** A color picked from a picture, and where: x and y are 0–1 of its size. */
export type PickedColor = { x: number; y: number; hex: string };
