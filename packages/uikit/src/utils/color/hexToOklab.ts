import { rgbToOklab } from "./rgbToOklab";
import type { Oklab } from "./types";

const HEX = /^#([0-9a-f]{6})$/i;

/** `#RRGGBB` to OKLab; undefined for anything that is not a six-digit hex. */
export function hexToOklab(hex: string): Oklab | undefined {
  const digits = HEX.exec(hex)?.[1];
  if (digits === undefined) {
    return;
  }
  const channel = (at: number) => Number.parseInt(digits.slice(at, at + 2), 16);
  return rgbToOklab(channel(0), channel(2), channel(4));
}
