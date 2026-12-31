import { describe, expect, test } from "bun:test";
import { readMergeVideoData } from "./readMergeVideoData";
import type { VideoMediaRef } from "./types";

const video = {
  kind: "video",
  assetId: "abc",
  mime: "video/mp4",
  size: 10,
  name: "merged.mp4",
  width: 768,
  height: 1344,
  durationMs: 15_000,
} satisfies VideoMediaRef;

describe("readMergeVideoData", () => {
  test("reads the stored fields", () => {
    expect(
      readMergeVideoData({
        seamless: false,
        loop: false,
        media: video,
        renderKey: "k",
      })
    ).toEqual({ seamless: false, loop: false, media: video, renderKey: "k" });
  });

  test("Merge Video defaults both switches on and the result to none", () => {
    expect(readMergeVideoData({})).toEqual({
      seamless: true,
      loop: true,
      media: null,
      renderKey: null,
    });
  });

  test("Edit Video only drops frames explicitly marked in a saved node", () => {
    expect(readMergeVideoData({ kind: "editVideo" })).toMatchObject({
      seamless: false,
      loop: false,
    });
    expect(
      readMergeVideoData({ kind: "editVideo", seamless: true })
    ).toMatchObject({
      seamless: true,
      loop: false,
    });
  });

  test("a stored ref of another kind is no result", () => {
    const image = { ...video, kind: "image" };
    expect(readMergeVideoData({ media: image }).media).toBeNull();
  });
});
