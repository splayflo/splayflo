import { stateVectorExceeds } from "./stateVectorExceeds";
import type { DeletedBy, VersionDocSides } from "./types";

/**
 * `stateVectorExceeds` that never throws: a vector that does not decode (or is
 * missing on a side that is held) counts as exceeding, so the version stays
 * listed rather than hiding what might hold lost content.
 */
function mightExceed(a: Uint8Array | null, b: Uint8Array | null): boolean {
  if (a === null || b === null) {
    return true;
  }
  try {
    return stateVectorExceeds(a, b);
  } catch {
    return true;
  }
}

/**
 * Whether the drawer lists a deletion version (spec §3, "Which deletion
 * versions the drawer offers"). Without a row for the canvas, never. A null
 * `deletedBy` reads as `elsewhere`, which lists what might hold content the
 * server never had. `elsewhere`: the device's copy did not delete the canvas
 * itself, and its copy holds something the server's state lacks. `device`: the
 * server held something the device's copy never saw.
 */
export function isListedDeletionVersion(
  deletedBy: DeletedBy | null,
  rows: readonly VersionDocSides[],
  canvasDocId: string
): boolean {
  const canvas = rows.find((row) => row.docId === canvasDocId);
  if (canvas === undefined) {
    return false;
  }
  if (deletedBy === "device") {
    return rows.some(
      (row) =>
        row.hasBefore &&
        row.hasCopy &&
        mightExceed(row.beforeVector, row.copyVector)
    );
  }
  if (canvas.hasCopy && canvas.copyDeleted !== false) {
    return false;
  }
  return rows.some(
    (row) =>
      (row.hasBefore &&
        row.hasCopy &&
        mightExceed(row.copyVector, row.beforeVector)) ||
      (row.hasCopy && !row.hasBefore)
  );
}
