import type { FlowCanvasSnapshot } from "@/canvases/types";
import { storedSnapshotText } from "./storedSnapshotText";
import { writeCanvasMeta } from "./writeCanvasMeta";
import { writeCanvasSnapshotStrict } from "./writeCanvasSnapshotStrict";

/**
 * One canvas save: the snapshot exactly as given, then its display meta.
 *
 * A snapshot whose text equals the stored text writes nothing, not even the
 * meta key: an open of a canvas autosaves once as React Flow settles, and
 * that must not move the canvas's "edited" time (D10).
 *
 * Throws if the snapshot write is refused, leaving the stored snapshot and
 * meta as they were. A refused meta write is logged, never thrown: the
 * snapshot is stored by then, and a save reported as failed after it was
 * stored makes a ledger write fail although its entry is on disk.
 */
export function saveCanvasSnapshot(
  storage: Storage,
  now: () => number,
  id: string,
  snapshot: FlowCanvasSnapshot
): void {
  if (storedSnapshotText(storage, id) === JSON.stringify(snapshot)) {
    return;
  }
  writeCanvasSnapshotStrict(id, snapshot, storage);
  try {
    writeCanvasMeta(storage, id, {
      updatedAt: now(),
      nodeCount: snapshot.nodes.length,
    });
  } catch (error) {
    console.warn(
      `flow: the display meta of canvas ${id} could not be written`,
      error
    );
  }
}
