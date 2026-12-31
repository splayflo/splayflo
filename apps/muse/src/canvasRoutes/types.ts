import type {
  CanvasListEntry,
  CanvasRouteData,
  SyncedFlowStorage,
} from "@splayflo/flow";
import type { MuseLaunchAttempt } from "@/offline/museLaunchAttempt";
import type { StoredPerson } from "@/session/types";

export type MuseCanvasRouteContext = {
  storage: SyncedFlowStorage;
  launch?: MuseLaunchAttempt;
} & (
  | { localOnly?: never; savedReader?: never }
  | {
      localOnly: true;
      savedReader: {
        person: StoredPerson;
        signal: AbortSignal;
        onRetry: () => void;
      };
    }
);

/**
 * Muse loaders return Flow's `CanvasRouteData` or a Muse-specific result.
 * - `question`: the first sign-in question shows (the move of this
 *   browser's canvases; answered from sync step 3's Task 6 on);
 * - `not-arrived`: the index found no canvas to open, because the list has
 *   not arrived (`unknown`) or arrived empty from this device's copy;
 *   nothing is created;
 * - `waiting`: the canvas has not arrived on this device; the route checks
 *   again as it may arrive.
 */
export type MuseCanvasRouteData =
  | CanvasRouteData
  | { kind: "question" }
  | { kind: "canvas-unavailable"; list: CanvasListEntry[] }
  | { kind: "not-arrived"; awaitingWriter?: true }
  | { kind: "waiting" };
