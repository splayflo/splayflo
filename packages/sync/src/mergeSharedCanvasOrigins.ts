import type { SharedCanvasWriteOrigin } from "./sharedCanvasTypes";

/** A merged update has known provenance only when every contributing row does. */
export function mergeSharedCanvasOrigins(
  rows: readonly { sharedOrigin?: SharedCanvasWriteOrigin }[]
): SharedCanvasWriteOrigin | undefined {
  if (
    rows.length === 0 ||
    rows.some(({ sharedOrigin }) => sharedOrigin === undefined)
  ) {
    return undefined;
  }
  if (rows.some(({ sharedOrigin }) => sharedOrigin === "new_adoption")) {
    return "new_adoption";
  }
  return rows.some(({ sharedOrigin }) => sharedOrigin === "new_canvas")
    ? "new_canvas"
    : "native";
}
