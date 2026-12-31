import { encodePng } from "@/core/llm/adapters/mock/encodePng";

const pixel = encodePng(1, 1, { r: 255, g: 0, b: 0 });
export const TINY_PNG_BASE64 = Buffer.from(pixel).toString("base64");

export function tinyPng(): Uint8Array {
  return pixel.slice();
}
