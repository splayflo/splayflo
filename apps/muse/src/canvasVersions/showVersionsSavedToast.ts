import type { VersionsSaved } from "@splayflo/flow";
import { toast } from "@splayflo/uikit";
import {
  CANVAS_LIST_ACTION,
  DELETED_KEPT_MANY_AFTER,
  DELETED_KEPT_ONE,
  VERSIONS_ACTION,
  VERSIONS_SAVED_MANY_AFTER,
  VERSIONS_SAVED_MANY_BEFORE,
  VERSIONS_SAVED_ONE,
} from "./constants";

function liveSentence(count: number): string | null {
  if (count === 0) {
    return null;
  }
  return count === 1
    ? VERSIONS_SAVED_ONE
    : `${VERSIONS_SAVED_MANY_BEFORE}${count}${VERSIONS_SAVED_MANY_AFTER}`;
}

function deletedSentence(count: number): string | null {
  if (count === 0) {
    return null;
  }
  return count === 1 ? DELETED_KEPT_ONE : `${count}${DELETED_KEPT_MANY_AFTER}`;
}

/**
 * The note after a reconnect (versions spec §8): one info toast, the live
 * canvases' sentence and the deleted ones' together (title, then
 * description) when both are present. With a live canvas its action is
 * "Versions", which opens the open canvas's panel when it is one of them,
 * else the first of them; with deleted ones only, "Canvas list", which opens
 * the drawer.
 */
export function showVersionsSavedToast(
  saved: VersionsSaved,
  on: {
    openVersions: (canvasId: string) => void;
    openDrawer: () => void;
    openCanvasId: string;
  }
): void {
  const live = liveSentence(saved.canvases.length);
  const deleted = deletedSentence(saved.deleted.length);
  const title = live ?? deleted;
  if (title === null) {
    return;
  }
  const target = saved.canvases.includes(on.openCanvasId)
    ? on.openCanvasId
    : saved.canvases[0];
  toast.info(title, {
    ...(live !== null && deleted !== null ? { description: deleted } : {}),
    action:
      target === undefined
        ? { label: CANVAS_LIST_ACTION, onClick: () => on.openDrawer() }
        : { label: VERSIONS_ACTION, onClick: () => on.openVersions(target) },
  });
}
