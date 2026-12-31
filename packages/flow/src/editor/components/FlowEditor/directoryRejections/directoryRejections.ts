import type { RejectedFile } from "@/media/types";

/**
 * The slice of `DataTransferItem` this module actually reads. Structural
 * rather than the full DOM type so a plain array of fakes satisfies it in
 * tests without a double assertion — a real `DataTransferItemList` still
 * satisfies it too, since its items only have more properties, not fewer.
 */
type DirectoryDropItem = {
  kind: string;
  webkitGetAsEntry?: () => { isDirectory: boolean; name: string } | null;
};

/**
 * Folders in a drop, as rejections.
 *
 * Skipped rather than fatal: a folder alongside four images must not cost you
 * the four images. Drop-only — paste and the picker have no item list, which is
 * why this is not inside `planMediaImport`.
 *
 * Where `webkitGetAsEntry` is missing this reports nothing and the folder falls
 * through to screening, which usually refuses it on an empty mime type.
 */
export function directoryRejections(
  items: Iterable<DirectoryDropItem> | null
): RejectedFile[] {
  if (!items) {
    return [];
  }
  const rejections: RejectedFile[] = [];
  for (const item of items) {
    if (item.kind !== "file" || typeof item.webkitGetAsEntry !== "function") {
      continue;
    }
    const entry = item.webkitGetAsEntry();
    if (entry?.isDirectory === true) {
      rejections.push({ name: entry.name, reason: "directory" });
    }
  }
  return rejections;
}
