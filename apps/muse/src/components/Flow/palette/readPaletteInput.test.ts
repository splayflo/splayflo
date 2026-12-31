import { expect, test } from "bun:test";
import type { MediaRef } from "@splayflo/flow";
import { readPaletteInput } from "./readPaletteInput";

const redImage = {
  kind: "image",
  assetId: "red-image",
  mime: "image/png",
  size: 2000,
  name: "red.png",
  width: 32,
  height: 32,
} satisfies MediaRef;

const blueImage = {
  ...redImage,
  assetId: "blue-image",
  name: "blue.png",
} satisfies MediaRef;

test("a one-item Reduce selection has the same image as a bare Media output", () => {
  expect(readPaletteInput(redImage)).toEqual({
    status: "image",
    image: redImage,
  });
  expect(readPaletteInput([redImage])).toEqual({
    status: "image",
    image: redImage,
  });
});

test("a multi-image selection asks for one image instead of picking an arbitrary item", () => {
  expect(readPaletteInput([redImage, blueImage])).toEqual({
    status: "multiple",
  });
});

test("keeps waiting for an empty selection or a nonimage payload", () => {
  expect(readPaletteInput([])).toEqual({ status: "waiting" });
  expect(readPaletteInput(null)).toEqual({ status: "waiting" });
  expect(readPaletteInput(undefined)).toEqual({ status: "waiting" });
  expect(readPaletteInput(["#FF0000"])).toEqual({ status: "waiting" });
});
