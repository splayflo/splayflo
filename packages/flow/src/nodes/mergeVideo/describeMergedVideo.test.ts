import { describe, expect, test } from "bun:test";
import { describeMergedVideo } from "./describeMergedVideo";
import type { VideoMediaRef } from "./types";

const video: VideoMediaRef = {
  kind: "video",
  assetId: "abc",
  mime: "video/mp4",
  size: 38_672_755,
  name: "merged.mp4",
  width: 768,
  height: 1344,
  durationMs: 15_375,
};

describe("describeMergedVideo", () => {
  test("short exports show their actual duration and file size", () => {
    expect(
      describeMergedVideo({ ...video, durationMs: 42, size: 23_486 })
    ).toBe("42 ms · 768×1344 · 23.5 kB");
    expect(describeMergedVideo({ ...video, durationMs: 1000, size: 960 })).toBe(
      "1.0 s · 768×1344 · 960 B"
    );
    expect(describeMergedVideo({ ...video, size: 1_000_000 })).toEndWith(
      "1.0 MB"
    );
  });

  test("states duration, size in pixels and file size", () => {
    const line = describeMergedVideo(video);
    const [duration, pixels, bytes] = line.split(" · ");
    expect(Number.parseFloat(duration ?? "")).toBeCloseTo(
      video.durationMs / 1000,
      1
    );
    expect(pixels).toBe(`${video.width}×${video.height}`);
    expect(Number.parseFloat(bytes ?? "")).toBeCloseTo(
      video.size / 1_000_000,
      1
    );
    expect(line.endsWith(" MB")).toBe(true);
  });
});
