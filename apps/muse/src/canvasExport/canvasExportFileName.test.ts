import { describe, expect, test } from "bun:test";
import { canvasExportFileName } from "./canvasExportFileName";

describe("canvasExportFileName", () => {
  test("takes the extension from the MIME subtype", () => {
    expect(canvasExportFileName("abc", "image/png")).toBe("abc.png");
    expect(canvasExportFileName("abc", "video/mp4")).toBe("abc.mp4");
  });

  test("drops MIME parameters", () => {
    expect(canvasExportFileName("abc", "video/webm;codecs=vp9")).toBe(
      "abc.webm"
    );
  });

  test("falls back to bin when the type names no subtype", () => {
    expect(canvasExportFileName("abc", "")).toBe("abc.bin");
    expect(canvasExportFileName("abc", "image/")).toBe("abc.bin");
  });
});
