import type { CanvasListEntry } from "@/storage/types";

/**
 * The canvas `/flow` opens. It is the one this device opened last, while it
 * is still listed. Otherwise it is the one edited most recently: `editedAt` is
 * the canvas's own meta time, else the list's. With nothing listed, none.
 */
export function pickCanvasToOpen(
  entries: readonly CanvasListEntry[],
  lastOpened: string | null
): string | null {
  if (lastOpened !== null && entries.some((entry) => entry.id === lastOpened)) {
    return lastOpened;
  }

  let newest: CanvasListEntry | null = null;
  for (const entry of entries) {
    if (newest === null || entry.editedAt > newest.editedAt) {
      newest = entry;
    }
  }
  return newest?.id ?? null;
}
