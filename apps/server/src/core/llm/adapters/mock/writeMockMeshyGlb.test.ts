import { expect, test } from "bun:test";
import { Blob } from "node:buffer";
import { gltfObjects } from "@/domains/muse/artifacts/meshGlbRanges";
import { readStagedGlb } from "@/domains/muse/artifacts/readStagedGlb";
import { validateMeshyGlb } from "@/domains/muse/artifacts/validateMeshyGlb";
import { readNormalizedPng } from "@/domains/muse/generation/segmentImage/segmentRaster";
import { writeMockMeshyGlb } from "./writeMockMeshyGlb";

test("the textured model embeds two opaque red pixels in its PNG", async () => {
  const file = new Blob([writeMockMeshyGlb(true)]);
  expect(await validateMeshyGlb(file, true)).toBe(true);
  const staged = await readStagedGlb(file);
  if (!staged) {
    throw new Error("Missing model");
  }
  const image = gltfObjects(staged.root.images)?.[0];
  expect(image?.mimeType).toBe("image/png");
  const index = image?.bufferView;
  if (typeof index !== "number") {
    throw new Error("Missing embedded image");
  }
  const range = gltfObjects(staged.root.bufferViews)?.[index];
  const offset = range?.byteOffset;
  const length = range?.byteLength;
  if (typeof offset !== "number" || typeof length !== "number") {
    throw new Error("Missing texture range");
  }
  const start = staged.binAt + offset;
  const bytes = await file.slice(start, start + length).arrayBuffer();
  const png = readNormalizedPng(new Uint8Array(bytes));
  expect([png.width, png.height]).toEqual([2, 1]);
  expect([...png.rows]).toEqual([0, 255, 0, 0, 255, 255, 0, 0, 255]);
});

test("the plain model has no image and cannot satisfy a texture request", async () => {
  const file = new Blob([writeMockMeshyGlb(false)]);
  expect(await validateMeshyGlb(file, false)).toBe(true);
  expect(await validateMeshyGlb(file, true)).toBe(false);
  const staged = await readStagedGlb(file);
  expect(staged?.root.images).toBeUndefined();
});
