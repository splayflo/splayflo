import { canonicalizeJson } from "@splayflo/models";
import type { SubmissionManifest } from "@splayflo/wire";
import type { CheckedImage, CheckedVideo } from "./types";
export async function requestDigest(
  manifest: SubmissionManifest,
  files: ReadonlyMap<number, CheckedImage>,
  videos: ReadonlyMap<number, CheckedVideo> = new Map()
): Promise<string> {
  const inputs = manifest.inputs.map((input) => {
    if (input.kind !== "image" && input.kind !== "video") {
      return input;
    }
    const file =
      input.kind === "image"
        ? files.get(input.fileIndex)
        : videos.get(input.fileIndex);
    if (!file) {
      throw new Error("Missing digest input");
    }
    const { fileIndex: _index, ...use } = input;
    return { ...use, fileSha256: file.sha256 };
  });
  const canonical = canonicalizeJson({ ...manifest, inputs });
  return `sha256:${Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonical))).toString("hex")}`;
}
