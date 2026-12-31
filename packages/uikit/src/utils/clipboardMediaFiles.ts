/** The slice of `DataTransferItem` this module actually reads. */
type ClipboardMediaItem = {
  kind: string;
  getAsFile: () => File | null;
};

/**
 * The slice of `DataTransfer` this module actually reads. Structural rather
 * than `Pick<DataTransfer, "files" | "items">` so a plain `{ files, items }`
 * object of arrays satisfies it in tests without a double assertion — a real
 * `DataTransfer` still satisfies it too, since `FileList` and
 * `DataTransferItemList` are both iterable and their items only carry more
 * properties, not fewer.
 */
type ClipboardMediaSource = {
  files: Iterable<File>;
  items: Iterable<ClipboardMediaItem>;
};

/**
 * Files on a paste event, from wherever the browser put them.
 *
 * `files` first, then `items`: browsers disagree about where a screenshot
 * lands, and reading only `files` misses it on some of them.
 */
export function clipboardMediaFiles(data: ClipboardMediaSource | null): File[] {
  if (!data) {
    return [];
  }
  const direct = Array.from(data.files);
  if (direct.length > 0) {
    return direct;
  }
  const fromItems: File[] = [];
  for (const item of data.items) {
    if (item.kind !== "file") {
      continue;
    }
    const file = item.getAsFile();
    if (file) {
      fromItems.push(file);
    }
  }
  return fromItems;
}
