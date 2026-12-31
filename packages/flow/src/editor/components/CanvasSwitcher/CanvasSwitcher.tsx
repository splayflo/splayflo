import { CanvasDrawer, CanvasEdgeTab } from "@splayflo/uikit";
import type { Node } from "@xyflow/react";
import * as React from "react";
import { pickCanvasToOpen } from "@/canvases/pickCanvasToOpen";
import { hasMediaLedgerEntries } from "@/nodes/llm/hasMediaLedgerEntries";
import type { NodeTakedown } from "@/registry/types";
import { CanvasListUnreadableError, TabInertError } from "@/storage/errors";
import { useFlowStorage } from "@/storage/FlowStorageContext";
import type { CanvasListEntry } from "@/storage/types";
import { closeFlowCanvas, reopenFlowCanvas } from "@/stores/flowClosedCanvases";
import { resolvesWithin } from "@/utils/resolvesWithin";
import {
  CANVAS_ACTION_FAILED_MESSAGE,
  CANVAS_DELETE_SIGNING_OUT_MESSAGE,
  CANVAS_HAS_MEDIA_JOBS_MESSAGE,
  CANVAS_LIST_UNKNOWN_MESSAGE,
  CANVAS_LIST_UNREADABLE_MESSAGE,
  CANVAS_OPEN_ELSEWHERE_MESSAGE,
  CANVAS_STILL_CLOSING_MESSAGE,
  CANVAS_STILL_OPEN_MESSAGE,
  CANVAS_UNREADABLE_DELETE_LABEL,
  CANVAS_UNREADABLE_QUESTION,
  CANVAS_WAITING_QUESTION,
  CLOSE_WAIT_MS,
} from "./constants";
import { formatRelativeTime } from "./formatRelativeTime/formatRelativeTime";
import { removeRefusalMessage } from "./removeRefusalMessage";

/**
 * Shows a refusal, or a question with one action. UIKit's `toast.error`
 * fits it, so apps pass that.
 */
export type CanvasSwitcherNotify = {
  (
    message: string,
    options?: {
      action?: { label: string; onClick: () => void };
      duration?: number;
      /** A notice raised with the id of one still shown replaces it. */
      id?: string;
      /** Work under way, not a refusal: shown as a plain notice. */
      busy?: boolean;
    }
  ): void;
  /** Takes down the notice raised with this id, when one is shown. */
  dismiss?: (id: string) => void;
};

type CanvasSwitcherProps = {
  activeCanvasId: string;
  /** The drawer can navigate saved canvases during a local-only session. */
  localOnly?: boolean;
  readOnly?: boolean;
  /** The canvas list the route's loader read; shown until the switcher reads a newer one. */
  list: CanvasListEntry[];
  /** Opens a canvas; resolves once the router has loaded it. */
  navigateToCanvas(canvasId: string): Promise<void>;
  notify?: CanvasSwitcherNotify;
  /**
   * The takedown of a node's kind (`FlowNodeSpec.takedown`): a canvas
   * holding a node whose takedown is up asks that node's question before it
   * is deleted, and takes each such node's thing down once it is gone.
   */
  takedownOf?: (node: Node) => NodeTakedown | undefined;
  /** Rendered in the drawer below the canvas list. */
  footer?: React.ReactNode;
  /**
   * Makes the drawer's open state the caller's, as Muse's note opens the
   * drawer and its footer must know when it opens. Without it the switcher
   * keeps its own state. With it the switcher never changes the state
   * itself: it asks through `onDrawerOpenChange`, so a `drawerOpen` given
   * without `onDrawerOpenChange` leaves a drawer nothing can close.
   */
  drawerOpen?: boolean;
  /**
   * Every open and close the switcher wants, such as the edge tab's press or
   * a picked canvas. With `drawerOpen` it is a request the caller answers by
   * changing `drawerOpen`. Without `drawerOpen` it fires as a notification
   * only, after the switcher changed its own state.
   */
  onDrawerOpenChange?: (open: boolean) => void;
};

/** A list the switcher read itself, tied to the loader list it replaces. */
type RefreshedList = {
  from: CanvasListEntry[];
  entries: CanvasListEntry[];
};

/**
 * The canvas tab and drawer. It never reads a snapshot to show the list
 * (D10): the list, with each canvas's node count and edit time, comes from
 * the route's loader and from `storage.canvases.list()`. It reads the list
 * again when the drawer opens, because every save moves a meta key, and
 * after a rename or a delete. Create reads it too, and opens the new canvas
 * behind the drawer, which stays open with the new row's rename field up;
 * the navigation's loader then brings the new list.
 *
 * Delete the open canvas immediately or cancel with a message. Never queue
 * the deletion for later. Wait for it to finish before opening or creating
 * another canvas. Check the following conditions in order.
 * 1. a canvas open in another tab is refused (`openElsewhere`);
 * 2. a canvas with media jobs is refused, and one that cannot be read, or
 *    has not arrived on this device (`waiting`), is deleted only after the
 *    person confirms it, and so is one holding a node whose kind's
 *    takedown is up (`takedownOf`), whose thing is taken down once the
 *    canvas is removed;
 * 3. a canvas open in this tab is closed in place (`closeFlowCanvas`): its
 *    editor unmounts, which saves its last edit (D1);
 * 4. the delete waits, at most `CLOSE_WAIT_MS`, for this tab's session on
 *    the canvas to close; a live lease by then means it was opened again;
 * 5. `remove`, which takes the canvas's lock and refuses again if something
 *    changed;
 * 6. only then, for the canvas that was open and only if the person is still
 *    on it, the next canvas opens: the one edited last, or a new blank one
 *    when none is left. Its loader reads a
 *    list that no longer holds the deleted canvas. A list that cannot be
 *    read, or has not arrived (`unknown`), opens and creates nothing, and
 *    says so.
 * A cancel after step 3, or a removal that throws, reopens the canvas where
 * it was, through the storage's `canvases.reopen` where it has one (the
 * synced kind's waits for a sign-out's end: a sign-out that made the tab
 * inert meanwhile refuses the removal, and an editor mounting then could
 * take no lease), and says "Not deleted: this browser was signing out."
 * for that refusal. A second press on "Confirm delete" while a delete runs
 * does nothing.
 */
export function CanvasSwitcher({
  activeCanvasId,
  localOnly = false,
  readOnly = false,
  list,
  navigateToCanvas,
  notify,
  takedownOf,
  footer,
  drawerOpen,
  onDrawerOpenChange,
}: CanvasSwitcherProps) {
  const storage = useFlowStorage();
  const canManage = !(localOnly || readOnly);
  const [ownOpen, setOwnOpen] = React.useState(false);
  const controlled = drawerOpen !== undefined;
  const open = drawerOpen ?? ownOpen;
  const onDrawerOpenChangeRef = React.useRef(onDrawerOpenChange);
  onDrawerOpenChangeRef.current = onDrawerOpenChange;
  // Every open and close goes through here: the caller's when it holds the
  // state, else the switcher's own.
  const setOpen = React.useCallback(
    (nextOpen: boolean) => {
      if (!controlled) {
        setOwnOpen(nextOpen);
      }
      onDrawerOpenChangeRef.current?.(nextOpen);
    },
    [controlled]
  );
  const [refreshed, setRefreshed] = React.useState<RefreshedList | null>(null);
  // The canvas just created here, whose row opens its rename field.
  const [renamingId, setRenamingId] = React.useState<string | null>(null);
  // Read by a delete that outlives the render it started in.
  const activeIdRef = React.useRef(activeCanvasId);
  activeIdRef.current = activeCanvasId;
  const notifyRef = React.useRef(notify);
  notifyRef.current = notify;
  const takedownOfRef = React.useRef(takedownOf);
  takedownOfRef.current = takedownOf;
  // The canvases whose delete is running in this tab.
  const deletingRef = React.useRef(new Set<string>());
  // A newer loader list (a navigation, a stale reload) wins over a list the
  // switcher read against an older one.
  const entries =
    refreshed !== null && refreshed.from === list ? refreshed.entries : list;

  const report = React.useCallback((error: unknown) => {
    console.warn("flow: canvas switcher action failed", error);
    notifyRef.current?.(
      error instanceof CanvasListUnreadableError
        ? CANVAS_LIST_UNREADABLE_MESSAGE
        : CANVAS_ACTION_FAILED_MESSAGE
    );
  }, []);

  const refresh = React.useCallback(async () => {
    const read = await storage.canvases.list();

    switch (read.kind) {
      case "unreadable":
      case "unknown":
        // The list shown stays: a list that cannot be read or has not arrived
        // is no empty one.
        return;
      case "absent":
        setRefreshed({ from: list, entries: [] });
        return;
      case "present":
        setRefreshed({ from: list, entries: read.value });
        return;
      default: {
        const _exhaustive: never = read;
        throw new Error(
          `Unhandled list answer: ${JSON.stringify(_exhaustive)}`
        );
      }
    }
  }, [list, storage]);

  // In a kind that syncs, the account's list also changes on other devices
  // and tabs (sync spec §8, `onListChange`): read it again at each change, so
  // the edge tab and an open drawer show a rename, a new canvas or a delete
  // made there.
  const { sync } = storage;
  React.useEffect(() => {
    if (sync === null) {
      return;
    }
    return sync.onListChange(() => {
      refresh().catch(report);
    });
  }, [refresh, report, sync]);

  // A drawer the caller holds is read when `drawerOpen` turns true, however
  // it was turned on; one the switcher holds is read as it opens, below.
  const refreshRef = React.useRef(refresh);
  refreshRef.current = refresh;
  React.useEffect(() => {
    if (!controlled) {
      return;
    }
    if (drawerOpen) {
      refreshRef.current().catch(report);
    } else {
      setRenamingId(null);
    }
  }, [controlled, drawerOpen, report]);

  const onOpenChange = React.useCallback(
    (nextOpen: boolean) => {
      if (nextOpen) {
        if (!controlled) {
          refresh().catch(report);
        }
      } else {
        setRenamingId(null);
      }

      setOpen(nextOpen);
    },
    [controlled, refresh, report, setOpen]
  );

  const goTo = React.useCallback(
    (canvasId: string) => {
      setOpen(false);
      setRenamingId(null);
      navigateToCanvas(canvasId).catch(report);
    },
    [navigateToCanvas, report, setOpen]
  );

  const createCanvas = React.useCallback(async () => {
    const meta = await storage.canvases.create();
    setRenamingId(meta.id);
    await refresh();
    await navigateToCanvas(meta.id);
  }, [navigateToCanvas, refresh, storage]);

  const renameCanvas = React.useCallback(
    async (id: string, name: string) => {
      await storage.canvases.rename(id, name);
      await refresh();
    },
    [refresh, storage]
  );

  const deleteCanvas = React.useCallback(
    async (id: string) => {
      // The synced kind's waits for a sign-out's end; the local kind has none.
      const reopen = storage.canvases.reopen ?? reopenFlowCanvas;
      // Forwards only what was given: a caller's notify sees one argument for
      // a plain message, as `toast.error(message)` would.
      const say: CanvasSwitcherNotify = (message, options) => {
        if (options === undefined) {
          notifyRef.current?.(message);
        } else {
          notifyRef.current?.(message, options);
        }
      };

      const askToDelete = (question: string) => {
        say(question, {
          // A question stays until it is answered or closed.
          duration: Number.POSITIVE_INFINITY,
          action: {
            label: CANVAS_UNREADABLE_DELETE_LABEL,
            onClick: () => {
              removeNow(true).catch(report);
            },
          },
        });
      };

      /** Resolves true once the canvas is removed. */
      async function removeNow(unreadable: boolean): Promise<boolean> {
        const wasOpen = id === activeIdRef.current;
        if (wasOpen) {
          setOpen(false);
          closeFlowCanvas(id);
        }

        let removed: boolean;
        try {
          removed = await closeAndRemove(unreadable);
        } catch (error) {
          // The removal never finished: the canvas comes back where it was.
          reopen(id);
          if (!(error instanceof TabInertError)) {
            await refresh();
            throw error;
          }
          // A sign-out made the tab inert while the delete waited (sync spec
          // §12): nothing was deleted, so the list shown stays as it is.
          say(CANVAS_DELETE_SIGNING_OUT_MESSAGE);
          return false;
        }
        if (!removed) {
          await refresh();
          return false;
        }

        try {
          // Only while the person is still on the canvas that was deleted: one
          // who picked another canvas during the wait stays on it.
          if (wasOpen && activeIdRef.current === id) {
            const read = await storage.canvases.list();
            let remaining: CanvasListEntry[];
            switch (read.kind) {
              case "unreadable":
                // Nothing is created over a list that cannot be read.
                throw new CanvasListUnreadableError(read.reason);
              case "unknown":
                // Nor over one that has not arrived: the canvases are on the
                // server, not missing.
                say(CANVAS_LIST_UNKNOWN_MESSAGE);
                return true;
              case "absent":
                remaining = [];
                break;
              case "present":
                remaining = read.value;
                break;
              default: {
                const _exhaustive: never = read;
                throw new Error(
                  `Unhandled list answer: ${JSON.stringify(_exhaustive)}`
                );
              }
            }
            const nextId =
              pickCanvasToOpen(
                remaining,
                await storage.canvases.lastOpened()
              ) ?? (await storage.canvases.create()).id;
            await navigateToCanvas(nextId);
          }
        } finally {
          await refresh();
        }
        return true;
      }

      /** Waits for the session to close, then removes. False: cancelled, said why. */
      async function closeAndRemove(unreadable: boolean): Promise<boolean> {
        const closed = await resolvesWithin(
          storage.canvases.whenClosed(id),
          CLOSE_WAIT_MS
        );
        // Once the session closed, a live lease means the canvas was opened
        // again, and removing it would leave that editor's saves behind.
        const openAgain = storage.canvases.sessionStatus(id).get() !== "none";
        if (openAgain || !closed) {
          reopen(id);
          say(
            openAgain ? CANVAS_STILL_OPEN_MESSAGE : CANVAS_STILL_CLOSING_MESSAGE
          );
          return false;
        }

        const result = await storage.canvases.remove(id, { unreadable });
        if (!result.removed) {
          reopen(id);
          if (result.reason === "unreadable") {
            askToDelete(CANVAS_UNREADABLE_QUESTION);
          } else {
            const message = removeRefusalMessage(result.reason);
            if (message !== null) {
              say(message);
            }
          }
          return false;
        }
        return true;
      }

      // A second press on "Confirm delete" while the first delete runs would
      // meet this tab's own removal holding the canvas lock.
      if (deletingRef.current.has(id)) {
        return;
      }
      deletingRef.current.add(id);
      try {
        if (await storage.canvases.openElsewhere(id)) {
          say(CANVAS_OPEN_ELSEWHERE_MESSAGE);
          return;
        }

        const loaded = await storage.canvases.load(id);
        if (
          loaded.kind === "present" &&
          loaded.value.snapshot.nodes.some((node) =>
            hasMediaLedgerEntries(node.data)
          )
        ) {
          say(CANVAS_HAS_MEDIA_JOBS_MESSAGE);
          return;
        }
        const upNodes =
          loaded.kind === "present"
            ? loaded.value.snapshot.nodes.flatMap((node) => {
                const takedown = takedownOfRef.current?.(node);
                return takedown?.isUp(node.data) ? [{ node, takedown }] : [];
              })
            : [];
        const [firstUp] = upNodes;
        if (firstUp !== undefined) {
          say(firstUp.takedown.question, {
            duration: Number.POSITIVE_INFINITY,
            action: {
              label: CANVAS_UNREADABLE_DELETE_LABEL,
              onClick: () => {
                removeNow(false)
                  .then((removed) => {
                    if (!removed) {
                      return;
                    }
                    // Not awaited: a takedown that fails leaves the page to
                    // the server's cleanup.
                    for (const { node, takedown } of upNodes) {
                      takedown.takeDown(node.data).catch(report);
                    }
                  })
                  .catch(report);
              },
            },
          });
          return;
        }
        switch (loaded.kind) {
          case "unreadable":
            askToDelete(CANVAS_UNREADABLE_QUESTION);
            return;
          case "waiting":
            askToDelete(CANVAS_WAITING_QUESTION);
            return;
          case "absent":
          case "present":
            await removeNow(false);
            return;
          default: {
            const _exhaustive: never = loaded;
            throw new Error(
              `Unhandled load answer: ${JSON.stringify(_exhaustive)}`
            );
          }
        }
      } finally {
        deletingRef.current.delete(id);
      }
    },
    [navigateToCanvas, refresh, report, setOpen, storage]
  );

  const now = Date.now();
  const items = entries.map((entry) => ({
    id: entry.id,
    name: entry.name,
    nodeCount: entry.nodeCount,
    updatedAtLabel: formatRelativeTime(entry.editedAt, now),
  }));

  const activeName =
    entries.find((entry) => entry.id === activeCanvasId)?.name ?? "Canvas";

  return (
    <>
      <CanvasEdgeTab label={activeName} onClick={() => onOpenChange(true)} />

      <CanvasDrawer
        activeId={activeCanvasId}
        canvases={items}
        footer={footer}
        onCreate={canManage ? () => createCanvas().catch(report) : undefined}
        onDelete={
          canManage ? (id) => deleteCanvas(id).catch(report) : undefined
        }
        onOpenChange={onOpenChange}
        onRename={
          canManage
            ? (id, name) => renameCanvas(id, name).catch(report)
            : undefined
        }
        onSelect={goTo}
        open={open}
        renamingId={renamingId}
      />
    </>
  );
}
