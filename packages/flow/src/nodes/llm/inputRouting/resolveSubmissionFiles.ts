import type { MediaRef } from "@/assets/types";
import type { PersistedOperationSubmit } from "./types";

export async function resolveSubmissionFiles(
  input: PersistedOperationSubmit,
  resolveSource: (ref: MediaRef) => Promise<Blob | null>
): Promise<readonly Blob[] | null> {
  const files: Blob[] = [];
  for (const asset of input.assets) {
    if (asset.fileIndex !== files.length) {
      return null;
    }
    const file = await resolveSource(asset.ref);
    if (file === null) {
      return null;
    }
    files.push(file);
  }
  return input.manifest.inputs.every(
    (item) =>
      (item.kind !== "image" && item.kind !== "video") ||
      item.fileIndex < files.length
  )
    ? files
    : null;
}
