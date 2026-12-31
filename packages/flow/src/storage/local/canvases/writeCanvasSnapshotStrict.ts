import type { FlowCanvasSnapshot } from "@/canvases/types";
import { FLOW_CANVAS_SNAPSHOT_KEY_PREFIX } from "./constants";

/**
 * Writes the canvas snapshot. Throws when storage refuses the write: a save
 * must be able to say it failed, and a ledger transition must not let a
 * request leave when its plan was not stored.
 */
export function writeCanvasSnapshotStrict(
  id: string,
  snapshot: FlowCanvasSnapshot,
  storage: Storage = localStorage
): void {
  storage.setItem(
    `${FLOW_CANVAS_SNAPSHOT_KEY_PREFIX}${id}`,
    JSON.stringify(snapshot)
  );
}
