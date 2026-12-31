import * as Y from "yjs";
import type { SyncHistoryVersion } from "./types";

/** A version's map: every field but its id, which is the map's key. */
export function versionMapOf(version: SyncHistoryVersion): Y.Map<unknown> {
  return new Y.Map<unknown>(
    Object.entries(version).filter(
      ([key, value]) => key !== "id" && value !== undefined
    )
  );
}
