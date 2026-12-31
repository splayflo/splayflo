import {
  RestoredNotListedError,
  type SyncedFlowStorage,
  SyncOfflineError,
  SyncRemoteError,
} from "@splayflo/flow";
import type { DeletedCanvasEntry } from "@splayflo/sync";
import {
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  MOTION_PATTERNS,
  toast,
} from "@splayflo/uikit";
import { AnimatePresence, motion } from "motion/react";
import * as React from "react";
import {
  RESTORE_FAILED_TEXT,
  RESTORE_NEEDS_CONNECTION_TEXT,
} from "@/canvasVersions/constants";
import { formatVersionTime } from "@/canvasVersions/VersionsPanel/formatVersionTime";
import {
  CANCEL,
  CONFIRM_RESTORE_AS_NEW_AFTER,
  CONFIRM_RESTORE_AS_NEW_BEFORE,
  COPY_GONE_TEXT,
  DELETED_CANVASES_HEADING,
  NOT_DELETED_CODE,
  NOT_DELETED_TEXT,
  RESTORE_AS_NEW,
  RESTORED_NOT_LISTED_AFTER,
  RESTORED_NOT_LISTED_BEFORE,
} from "./constants";
import { describeDeletedCanvas } from "./describeDeletedCanvas";

export type DeletedCanvasesProps = {
  /** Whether the drawer is open: each opening asks the server again. */
  open: boolean;
  /** Opens a canvas; resolves once the router has loaded it. */
  navigateToCanvas: (canvasId: string) => Promise<void>;
  storage: SyncedFlowStorage;
};

/** The canvas whose "Restore as new" was pressed, which the confirm asks about. */
type Asked = { canvasId: string; name: string };

/** What a refused restore as new shows, and whether the list is asked again. */
type Refusal = { show: () => void; reload: boolean };

const NONE: DeletedCanvasEntry[] = [];

/** The words and the reload for a rejected `restoreAsNew` (versions spec §8, "The drawer"). */
function refusalOf(error: unknown): Refusal {
  if (error instanceof RestoredNotListedError) {
    const text = `${RESTORED_NOT_LISTED_BEFORE}${error.canvasName}${RESTORED_NOT_LISTED_AFTER}`;
    return { show: () => toast.info(text), reload: true };
  }
  if (error instanceof SyncOfflineError) {
    return {
      show: () => toast.error(RESTORE_NEEDS_CONNECTION_TEXT),
      reload: false,
    };
  }
  if (error instanceof SyncRemoteError && error.kind === "not-found") {
    return { show: () => toast.error(COPY_GONE_TEXT), reload: true };
  }
  if (
    error instanceof SyncRemoteError &&
    error.kind === "conflict" &&
    error.code === NOT_DELETED_CODE
  ) {
    return { show: () => toast.error(NOT_DELETED_TEXT), reload: true };
  }
  // Anything else, a world mismatch and a lost answer included.
  return { show: () => toast.error(RESTORE_FAILED_TEXT), reload: false };
}

/**
 * A block on the `expand` pattern inside its list's `AnimatePresence`: it
 * clips only while it moves, never at rest.
 */
function ExpandItem({
  as,
  children,
  className,
}: {
  as: "section" | "li";
  children: React.ReactNode;
  className?: string;
}) {
  const [moving, setMoving] = React.useState(false);
  const Item = as === "section" ? motion.section : motion.li;
  return (
    <Item
      {...MOTION_PATTERNS.expand}
      className={moving ? "overflow-hidden" : undefined}
      onAnimationComplete={() => setMoving(false)}
      onAnimationStart={() => setMoving(true)}
    >
      <div className={className}>{children}</div>
    </Item>
  );
}

/**
 * The canvas drawer's footer in Muse (versions spec §8, "The drawer"): each
 * time the drawer opens it asks `deletedVersions()`, and lists the deleted
 * canvases with a saved copy under "Deleted, with a saved copy": the name,
 * the newest version's time and one line per kind of its versions. Offline,
 * or when the request fails, it shows nothing. "Restore as new" confirms
 * (UIKit's `Dialog`), calls `restoreAsNew` while its button spins
 * (`activity`), then opens the new canvas and asks the list again, so the
 * canvas leaves it. The section and each row enter and leave on `expand`.
 */
export function DeletedCanvases({
  open,
  navigateToCanvas,
  storage,
}: DeletedCanvasesProps) {
  const [canvases, setCanvases] = React.useState<DeletedCanvasEntry[]>(NONE);
  // Each opening starts empty, reset in the render that opens it; a close
  // keeps the list, so the drawer does not empty as it slides out.
  const [wasOpen, setWasOpen] = React.useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setCanvases(NONE);
    }
  }
  // Each ask's number: an answer that is no longer the latest is dropped.
  const asks = React.useRef(0);
  const list = React.useCallback(() => {
    asks.current += 1;
    const ask = asks.current;
    storage.sync.deletedVersions().then(
      (listed) => {
        if (asks.current === ask) {
          setCanvases(listed);
        }
      },
      (error: unknown) => {
        if (asks.current !== ask) {
          return;
        }
        if (!(error instanceof SyncOfflineError)) {
          console.warn("muse: the deleted canvases list failed", error);
        }
        setCanvases(NONE);
      }
    );
  }, [storage]);

  React.useEffect(() => {
    if (!open) {
      return;
    }
    list();
    return () => {
      asks.current += 1;
    };
  }, [open, list]);

  const [asking, setAsking] = React.useState<Asked | null>(null);
  // The confirm fades out after it is answered; it keeps the answered
  // question until that exit ends, so it does not empty first.
  const [held, setHeld] = React.useState<Asked | null>(null);
  if (asking !== null && held !== asking) {
    setHeld(asking);
  }
  const [running, setRunning] = React.useState<string | null>(null);

  const restore = (chosen: Asked) => {
    setAsking(null);
    setRunning(chosen.canvasId);
    storage.sync.restoreAsNew({ canvasId: chosen.canvasId }).then(
      (restored) => {
        setRunning(null);
        list();
        navigateToCanvas(restored.canvasId).catch((error: unknown) => {
          console.warn("muse: opening the restored canvas failed", error);
        });
      },
      (error: unknown) => {
        setRunning(null);
        if (!(error instanceof SyncOfflineError)) {
          console.warn("muse: the restore as new failed", error);
        }
        const refusal = refusalOf(error);
        refusal.show();
        if (refusal.reload) {
          list();
        }
      }
    );
  };

  return (
    <>
      <AnimatePresence initial={false}>
        {canvases.length > 0 ? (
          <ExpandItem
            as="section"
            className="flex flex-col gap-1 pt-3"
            key="deleted"
          >
            <p className="px-1 pb-1 text-muted-foreground text-section uppercase">
              {DELETED_CANVASES_HEADING}
            </p>
            <ul className="flex flex-col">
              <AnimatePresence initial={false}>
                {canvases.map((canvas) => {
                  const { name, lines } = describeDeletedCanvas(canvas);
                  return (
                    <ExpandItem
                      as="li"
                      className="flex flex-col gap-1.5 rounded-xl px-3 py-2"
                      key={canvas.canvasId}
                    >
                      <div className="flex flex-col gap-0.5">
                        <span className="truncate text-foreground text-sm">
                          {name}
                        </span>
                        <span className="text-muted-foreground text-xs">
                          {formatVersionTime(canvas.createdAt)}
                        </span>
                      </div>
                      {lines.map((line) => (
                        <p className="text-muted-foreground text-xs" key={line}>
                          {line}
                        </p>
                      ))}
                      <Button
                        className="self-start"
                        disabled={running !== null}
                        loading={running === canvas.canvasId}
                        onClick={() =>
                          setAsking({ canvasId: canvas.canvasId, name })
                        }
                        size="sm"
                        type="button"
                        variant="outline"
                      >
                        {RESTORE_AS_NEW}
                      </Button>
                    </ExpandItem>
                  );
                })}
              </AnimatePresence>
            </ul>
          </ExpandItem>
        ) : null}
      </AnimatePresence>
      <Dialog
        onOpenChange={(next) => {
          // The close button and a click outside answer Cancel.
          if (!next) {
            setAsking(null);
          }
        }}
        open={asking !== null}
      >
        <DialogContent
          onAnimationEnd={(event) => {
            if (event.target === event.currentTarget && asking === null) {
              setHeld(null);
            }
          }}
          onEscapeKeyDown={(event) => {
            // Escape answers Cancel and stops there: the drawer under the
            // confirm, which closes on an Escape nothing claimed, stays open.
            event.preventDefault();
            setAsking(null);
          }}
        >
          {held === null ? null : (
            <>
              <DialogHeader>
                <DialogTitle>{`${CONFIRM_RESTORE_AS_NEW_BEFORE}${held.name}${CONFIRM_RESTORE_AS_NEW_AFTER}`}</DialogTitle>
              </DialogHeader>
              <DialogFooter>
                <Button
                  onClick={() => setAsking(null)}
                  type="button"
                  variant="plain"
                >
                  {CANCEL}
                </Button>
                <Button
                  onClick={() => {
                    if (asking !== null) {
                      restore(asking);
                    }
                  }}
                  type="button"
                >
                  {RESTORE_AS_NEW}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
