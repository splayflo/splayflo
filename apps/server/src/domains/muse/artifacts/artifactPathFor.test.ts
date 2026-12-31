import { describe, expect, test } from "bun:test";
import { dirname, isAbsolute, resolve } from "node:path";
import { artifactPathFor } from "./artifactPathFor";

const DIR = "/tmp/muse-media";

describe("artifactPathFor", () => {
  test("never places a raw id in the path", () => {
    const path = artifactPathFor(DIR, "openrouter/../gen-1", "tok", "media");
    expect(path).not.toContain("gen-1");
    expect(path).not.toContain("..");
  });

  test("stays inside the media directory for hostile ids", () => {
    for (const id of ["../../etc/passwd", "a/b/c", "..", "🎬"]) {
      const path = artifactPathFor(DIR, id, "tok", "media");
      expect(isAbsolute(path)).toBe(true);
      expect(dirname(resolve(path))).toBe(resolve(DIR));
    }
  });

  test("two attempts on one job never share a final path (I5)", () => {
    const a = artifactPathFor(DIR, "vj_a", "token-a", "media");
    const b = artifactPathFor(DIR, "vj_a", "token-b", "media");
    expect(a).not.toBe(b);
  });

  test("the temp and final names differ only by suffix", () => {
    const part = artifactPathFor(DIR, "vj_a", "tok", "part");
    const media = artifactPathFor(DIR, "vj_a", "tok", "media");
    expect(part.endsWith(".part")).toBe(true);
    expect(media.endsWith(".media")).toBe(true);
    expect(part.slice(0, -5)).toBe(media.slice(0, -6));
  });

  test("reconstructs the saved filename from a legacy job id and a sanitized token", () => {
    // Independent fixture from `printf 'café/../🎬' | shasum -a 256`.
    const digest =
      "b41a704d1b4ee9e3b1091a43a4af6ea246dd5f01b57b2df74d69ce2ae0cce0b8";
    expect(artifactPathFor(DIR, "café/../🎬", "A1./_b-2", "media")).toBe(
      `${DIR}/${digest}.A1_b-2.media`
    );
  });
});
