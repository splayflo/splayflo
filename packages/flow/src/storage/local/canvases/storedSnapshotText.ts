import { readCanvasSnapshotText } from "./readCanvasSnapshotText";

/** The stored text, or null when there is none or it cannot be read. */
export function storedSnapshotText(
  storage: Storage,
  id: string
): string | null {
  try {
    return readCanvasSnapshotText(storage, id);
  } catch {
    return null;
  }
}
