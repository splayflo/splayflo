import { type SyncedFlowStorage, SyncOfflineError } from "@splayflo/flow";
import type { VersionEntry, VersionSide } from "@splayflo/sync";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  toast,
} from "@splayflo/uikit";
import * as React from "react";
import { agentConnectionLabel } from "@/agentAccess/agentConnectionLabel";
import type { AgentOwnerApi } from "@/agentAccess/createAgentOwnerApi";
import type { RestoreNotices } from "@/canvasVersions/types";
import {
  CANCEL,
  CARDS_AFTER,
  CONFIRM_BODY,
  CONFIRM_BODY_HISTORIES_ONLY,
  HISTORY_ONLY,
  ONE_CARD,
  RESTORE,
  RESTORED_HISTORIES_ONLY_TEXT,
  RESTORED_TEXT,
  VERSIONS_EMPTY,
  VERSIONS_FAILED,
  VERSIONS_FOOT,
  VERSIONS_OFFLINE,
  VERSIONS_TITLE_BEFORE,
} from "./constants";
import { describeVersion } from "./describeVersion";
import { formatVersionTime } from "./formatVersionTime";
import { runRestore } from "./runRestore";
import type { DescribedSide } from "./types";

/** The list as the panel last heard it, for the canvas it was asked for. */
type Listing =
  | { kind: "loading" }
  | { kind: "listed"; canvasId: string; versions: VersionEntry[] }
  | { kind: "offline"; canvasId: string }
  | { kind: "failed"; canvasId: string };

/** The side whose Restore was pressed, which the confirm asks about. */
type Asked = DescribedSide & { versionId: string };

const LOADING: Listing = { kind: "loading" };

export type VersionsPanelProps = {
  agentApi?: Pick<AgentOwnerApi, "canvas"> | null;
  canvasId: string;
  /** The canvas's list name as the route's loader read it: the title until the panel reads the list itself. */
  canvasName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The page's restored-elsewhere hold (`museRestoreNotices`). */
  notices: RestoreNotices;
  storage: SyncedFlowStorage;
  /** Whether the browser is online: a restore asked offline is refused at once. */
  isOnline: () => boolean;
};

function cardsText(cards: number | null): string {
  if (cards === null) {
    return HISTORY_ONLY;
  }
  return cards === 1 ? ONE_CARD : `${cards}${CARDS_AFTER}`;
}

/**
 * The Versions panel (versions spec §8, "The panel" and "Restore"): UIKit's
 * `Sheet` (the `panel` pattern), "Versions of <name>", the canvas's versions
 * newest first, asked each time it opens. While the list is asked it holds
 * its title and foot line only (settlement 17); offline, after a failed
 * request and with no version it says so. Each side's Restore opens a
 * confirm (UIKit's `Dialog`, the `dialog` pattern); while the restore runs,
 * that Restore shows a spinner and every Restore is off (`activity`). A
 * restore ends in a toast, and a success reloads the list in place (content
 * swapped in place is never animated).
 */
export function VersionsPanel({
  agentApi,
  canvasId,
  canvasName,
  open,
  onOpenChange,
  notices,
  storage,
  isOnline,
}: VersionsPanelProps) {
  const [listing, setListing] = React.useState<Listing>(LOADING);
  // Each opening starts from the title and foot line (settlement 17), reset
  // in the render that opens it, so no frame shows the last opening's list.
  // A close keeps the content, so the panel does not empty as it slides out.
  const [wasOpen, setWasOpen] = React.useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setListing(LOADING);
    }
  }
  // Each ask's number: an answer that is no longer the latest is dropped.
  const asks = React.useRef(0);
  const list = React.useCallback(() => {
    asks.current += 1;
    const ask = asks.current;
    storage.sync.versions(canvasId).then(
      (versions) => {
        if (asks.current === ask) {
          setListing({ kind: "listed", canvasId, versions });
        }
      },
      (error: unknown) => {
        if (asks.current !== ask) {
          return;
        }
        if (error instanceof SyncOfflineError) {
          setListing({ kind: "offline", canvasId });
          return;
        }
        console.warn("muse: the versions list failed", error);
        setListing({ kind: "failed", canvasId });
      }
    );
  }, [canvasId, storage]);

  React.useEffect(() => {
    if (!open) {
      return;
    }
    list();
    return () => {
      asks.current += 1;
    };
  }, [open, list]);

  // The canvas's name as the list holds it now. `canvasName` is the route
  // loader's, read once per navigation, so it lacks a rename made since in
  // this tab's drawer or on another device: the list is read at each
  // opening and at each change from elsewhere while the panel is open.
  const [listed, setListed] = React.useState<{
    canvasId: string;
    name: string;
  } | null>(null);
  // Each read's number: two reads answering out of order keep the newer.
  const nameAsks = React.useRef(0);
  const readName = React.useCallback(() => {
    nameAsks.current += 1;
    const ask = nameAsks.current;
    storage.canvases.list().then(
      (read) => {
        if (nameAsks.current !== ask) {
          return;
        }
        const entry =
          read.kind === "present"
            ? read.value.find((candidate) => candidate.id === canvasId)
            : undefined;
        if (entry !== undefined) {
          setListed({ canvasId, name: entry.name });
        }
      },
      (error: unknown) => {
        console.warn("muse: the canvas name for the versions panel", error);
      }
    );
  }, [canvasId, storage]);
  React.useEffect(() => {
    if (!open) {
      return;
    }
    readName();
    return storage.sync.onListChange(readName);
  }, [open, readName, storage]);
  const title = listed?.canvasId === canvasId ? listed.name : canvasName;
  // The canvas shown now and its list's ask: a restore that ends after the
  // panel moved to another canvas reloads nothing, so it never drops that
  // canvas's answer.
  const latest = React.useRef({ canvasId, list });
  React.useEffect(() => {
    latest.current = { canvasId, list };
  }, [canvasId, list]);

  const [asking, setAsking] = React.useState<Asked | null>(null);
  // The confirm fades out after it is answered; its body keeps the answered
  // question until that exit ends, so it does not empty first.
  const [held, setHeld] = React.useState<Asked | null>(null);
  if (asking !== null && held !== asking) {
    setHeld(asking);
  }
  const [running, setRunning] = React.useState<{
    versionId: string;
    side: VersionSide;
  } | null>(null);
  const [audience, setAudience] = React.useState<{
    asked: Asked;
    revision?: number;
    labels: string[];
    failed: boolean;
  } | null>(null);
  React.useEffect(() => {
    if (asking === null || agentApi == null) {
      return;
    }
    const request = new AbortController();
    agentApi.canvas(canvasId, request.signal).then((answer) => {
      if (request.signal.aborted) {
        return;
      }
      if (answer.kind === "ok") {
        const sharedWith = new Set(
          answer.value.grants.map(({ connectionId }) => connectionId)
        );
        setAudience({
          asked: asking,
          revision: answer.value.audienceRevision,
          labels: answer.value.connections
            .filter(
              ({ id, libraryAccess }) => libraryAccess || sharedWith.has(id)
            )
            .map(agentConnectionLabel),
          failed: false,
        });
        return;
      }
      setAudience({
        asked: asking,
        labels: [],
        failed: answer.kind !== "refused" || answer.code !== "unavailable",
      });
    });
    return () => request.abort();
  }, [agentApi, asking, canvasId]);
  const currentAudience = audience?.asked === asking ? audience : null;
  const heldAudience = audience?.asked === held ? audience : null;

  const restore = (chosen: Asked) => {
    const restoredCanvasId = canvasId;
    setAsking(null);
    setRunning({ versionId: chosen.versionId, side: chosen.side });
    runRestore(
      { storage, canvasId, notices, isOnline },
      {
        versionId: chosen.versionId,
        side: chosen.side,
        ...(currentAudience?.revision === undefined
          ? {}
          : { audienceRevision: currentAudience.revision }),
      }
    ).then((result) => {
      setRunning(null);
      if (result.kind === "refused") {
        toast.error(result.text);
        return;
      }
      toast.info(
        result.historiesOnly ? RESTORED_HISTORIES_ONLY_TEXT : RESTORED_TEXT
      );
      if (latest.current.canvasId === restoredCanvasId) {
        latest.current.list();
      }
    });
  };

  // A listing of another canvas reads as not yet asked.
  const shown =
    listing.kind === "loading" || listing.canvasId === canvasId
      ? listing
      : LOADING;

  let body: React.ReactNode = null;
  if (shown.kind === "offline") {
    body = <p className="text-muted-foreground text-sm">{VERSIONS_OFFLINE}</p>;
  } else if (shown.kind === "failed") {
    body = <p className="text-muted-foreground text-sm">{VERSIONS_FAILED}</p>;
  } else if (shown.kind === "listed" && shown.versions.length === 0) {
    body = <p className="text-muted-foreground text-sm">{VERSIONS_EMPTY}</p>;
  } else if (shown.kind === "listed") {
    body = (
      <ol className="-mx-1 flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-1">
        {shown.versions.map((entry) => {
          const { line, sides } = describeVersion(entry);
          return (
            <li className="flex flex-col gap-2" key={entry.versionId}>
              <div className="flex flex-wrap items-baseline gap-x-2 text-sm">
                <span className="font-medium text-foreground">
                  {formatVersionTime(entry.createdAt)}
                </span>
                <span className="text-muted-foreground">{line}</span>
              </div>
              <ul className="flex flex-col gap-1.5">
                {sides.map((side) => (
                  <li
                    className="flex items-center justify-between gap-3 rounded-field border border-glass-border px-3 py-2"
                    key={side.side}
                  >
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <span className="text-foreground text-sm">
                        {side.label}
                      </span>
                      <span className="text-muted-foreground text-xs">
                        {cardsText(side.cards)}
                      </span>
                    </div>
                    <Button
                      disabled={running !== null}
                      loading={
                        running?.versionId === entry.versionId &&
                        running.side === side.side
                      }
                      onClick={() =>
                        setAsking({ ...side, versionId: entry.versionId })
                      }
                      size="sm"
                      type="button"
                      variant="outline"
                    >
                      {RESTORE}
                    </Button>
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ol>
    );
  }

  return (
    <Sheet onOpenChange={onOpenChange} open={open}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>{`${VERSIONS_TITLE_BEFORE}${title}`}</SheetTitle>
        </SheetHeader>
        {body}
        <SheetFooter>
          <SheetDescription>{VERSIONS_FOOT}</SheetDescription>
        </SheetFooter>
        <Dialog
          onOpenChange={(next) => {
            // Escape, the close button and a click outside answer Cancel.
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
          >
            {held === null ? null : (
              <>
                <DialogHeader>
                  <DialogTitle>{held.question}</DialogTitle>
                  <DialogDescription>
                    {held.cards === null
                      ? CONFIRM_BODY_HISTORIES_ONLY
                      : CONFIRM_BODY}
                  </DialogDescription>
                </DialogHeader>
                {heldAudience?.labels.length ? (
                  <div className="flex flex-col gap-2 text-sm">
                    <p>
                      These connections will keep access to the restored canvas.
                    </p>
                    <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
                      {heldAudience.labels.map((label) => (
                        <li key={label}>{label}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {agentApi != null && asking !== null ? (
                  <p
                    aria-live="polite"
                    className={
                      currentAudience === null || currentAudience.failed
                        ? "text-sm"
                        : "sr-only"
                    }
                  >
                    {currentAudience === null
                      ? "Checking agent access…"
                      : currentAudience.failed
                        ? "Muse could not check who has access. Close Restore and try again."
                        : ""}
                  </p>
                ) : null}
                <DialogFooter>
                  <Button
                    onClick={() => setAsking(null)}
                    type="button"
                    variant="plain"
                  >
                    {CANCEL}
                  </Button>
                  <Button
                    disabled={
                      agentApi != null &&
                      (currentAudience === null || currentAudience.failed)
                    }
                    onClick={() => {
                      if (asking !== null) {
                        restore(asking);
                      }
                    }}
                    type="button"
                  >
                    {RESTORE}
                  </Button>
                </DialogFooter>
              </>
            )}
          </DialogContent>
        </Dialog>
      </SheetContent>
    </Sheet>
  );
}
