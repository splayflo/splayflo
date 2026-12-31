import { expect, test } from "bun:test";
import { crc32 } from "node:zlib";
import {
  normalizeSegmentRaster,
  readPngChunks,
} from "@/domains/muse/generation/segmentImage/segmentRaster";
import { TINY_PNG_BASE64, tinyPng } from "./tinyPng";

test("the naming fixture has a valid checksum for each PNG chunk", () => {
  const chunks = [...readPngChunks(tinyPng())];
  expect(chunks.map(({ tag }) => tag)).toEqual(["IHDR", "IDAT", "IEND"]);
  for (const { framed, tag } of chunks) {
    const bytes = Buffer.from(framed);
    const expected = crc32(bytes.subarray(4, -4));
    expect(bytes.readUInt32BE(bytes.length - 4), tag).toBe(expected);
  }
});

test("the naming fixture is one opaque red pixel, with fresh bytes per call", async () => {
  const first = tinyPng();
  const second = tinyPng();
  first.fill(0);
  expect(Buffer.from(second).toString("base64")).toBe(TINY_PNG_BASE64);
  const decoded = await normalizeSegmentRaster(second);
  expect([decoded.width, decoded.height]).toEqual([1, 1]);
  expect([...decoded.rows]).toEqual([0, 255, 0, 0, 255]);
});
