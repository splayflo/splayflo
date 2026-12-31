import { describe, expect, test } from "bun:test";
import { canvasDocId } from "./canvasDocId";
import { parseDocId } from "./parseDocId";

describe("canvasDocId", () => {
  test("encodes the canvas id, so a colon in it cannot split the document id", () => {
    expect(canvasDocId("a:b")).toBe("canvas:a%3Ab");
  });

  test("reads back as the canvas it was made from", () => {
    for (const canvasId of ["c1", "sample-sailing-trip-02", "a:b/c%d e?é😀"]) {
      expect(parseDocId(canvasDocId(canvasId))).toEqual({
        kind: "canvas",
        canvasId,
      });
    }
  });
});
