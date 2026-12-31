import type { FlowEditorControls } from "@splayflo/flow";
import {
  Button,
  ExpandBlock,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  toast,
} from "@splayflo/uikit";
import { AnimatePresence } from "motion/react";
import {
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { formatVersionTime } from "@/canvasVersions/VersionsPanel/formatVersionTime";
import {
  type AgentUndoStorage,
  pendingAgentUndo,
  recoverAgentUndo,
  settleAgentUndo,
} from "./agentUndo";
import type { AgentOwnerApi } from "./createAgentOwnerApi";
import { describeAgentRefusal } from "./describeAgentRefusal";
import type { AgentActivityCursor, AgentActivityEntry } from "./types";
import { useAgentActivity } from "./useAgentActivity";

type UndoStatus =
  | { kind: "idle" }
  | { kind: "running" | "checking"; changeId: string }
  | { kind: "saved" | "refused"; text: string };

function undoLabel(entry: AgentActivityEntry): string | null {
  switch (entry.undoState) {
    case "undone":
      return "Undone";
    case "expired":
      return "Undo expired";
    case "superseded":
      return "Changed since this edit";
    case "available":
      return entry.undoDeadline === null
        ? null
        : `Undo until ${formatVersionTime(entry.undoDeadline)}`;
    default:
      return null;
  }
}

export function AgentActivityPanel({
  api,
  canvasId,
  canvasTitle,
  scope,
  controls,
  open,
  onOpenChange,
  storage,
  storeId,
  trigger,
}: {
  api: Pick<AgentOwnerApi, "activity" | "activityEntry" | "undo">;
  canvasId: string;
  canvasTitle: string;
  scope: string;
  controls: RefObject<Pick<FlowEditorControls, "cardName" | "show"> | null>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  storage: AgentUndoStorage;
  storeId: string | null;
  trigger: RefObject<HTMLButtonElement | null>;
}) {
  const [undoing, setUndoing] = useState<UndoStatus>({ kind: "idle" });
  const inFlight = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const focusedUndo = useRef<{
    changeId: string;
    button: HTMLButtonElement;
    row: HTMLLIElement | null;
  } | null>(null);
  const read = useCallback(
    (signal: AbortSignal, before?: AgentActivityCursor) =>
      api.activity(canvasId, signal, before),
    [api, canvasId]
  );
  const readEntry = useCallback(
    (changeId: string, signal: AbortSignal) =>
      api.activityEntry(canvasId, changeId, signal),
    [api, canvasId]
  );
  const { announcements, loadOlder, loadingOlder, page, result, refresh } =
    useAgentActivity({
      active: storeId !== null || open,
      canvasId,
      read,
      readEntry,
      storeId,
    });
  const entries = page?.entries ?? null;
  const running = undoing.kind === "running";
  const checking = undoing.kind === "checking";

  useLayoutEffect(() => {
    if (!open) {
      focusedUndo.current = null;
      return;
    }
    const focused = focusedUndo.current;
    if (
      focused === null ||
      entries?.some(
        ({ changeId, undoState }) =>
          changeId === focused.changeId && undoState === "available"
      )
    ) {
      return;
    }
    focusedUndo.current = null;
    if (
      document.activeElement !== focused.button &&
      document.activeElement !== document.body
    ) {
      return;
    }
    const show = focused.row?.querySelector("[data-agent-show]");
    const status = focused.row?.querySelector("[data-agent-undo-state]");
    const next =
      show instanceof HTMLButtonElement && !show.disabled ? show : status;
    if (
      next instanceof HTMLElement &&
      next.isConnected &&
      next.closest("[inert]") === null
    ) {
      next.focus({ preventScroll: true });
    } else {
      heading.current?.focus({ preventScroll: true });
    }
  }, [entries, open]);

  const undo = useCallback(
    (
      entry: Parameters<typeof settleAgentUndo>[0]["entry"],
      replay: boolean,
      observedUndone = false
    ) => {
      if (inFlight.current) {
        return;
      }
      inFlight.current = true;
      setUndoing({ kind: "running", changeId: entry.changeId });
      settleAgentUndo({
        api,
        canvasId,
        entry,
        isOnline: () => navigator.onLine,
        replay,
        observedUndone,
        scope,
        storage,
        storeId,
      })
        .then(
          (result) => {
            if (result.kind === "ambiguous") {
              setUndoing({ kind: "checking", changeId: entry.changeId });
              return;
            }
            if (result.kind === "ok") {
              setUndoing({ kind: "saved", text: "Agent change undone." });
            } else {
              const name =
                result.nodeId === undefined
                  ? null
                  : controls.current?.cardName(result.nodeId);
              const text = describeAgentRefusal(result.code);
              setUndoing({
                kind: "refused",
                text: name ? `${text} Review ${name}.` : text,
              });
            }
            refresh();
          },
          () => {
            setUndoing({
              kind: "refused",
              text: "Muse could not confirm Undo. Refresh Activity and try again.",
            });
          }
        )
        .finally(() => {
          inFlight.current = false;
        });
    },
    [api, canvasId, controls, refresh, scope, storage, storeId]
  );

  useEffect(() => {
    if (!open) {
      return;
    }
    let active = true;
    const reconnect = () => {
      recoverAgentUndo(scope, canvasId, storeId, storage).then(
        (current) => {
          if (active && current !== null) {
            undo(current, false);
          }
        },
        () => undefined
      );
    };
    reconnect();
    window.addEventListener("online", reconnect);
    return () => {
      active = false;
      window.removeEventListener("online", reconnect);
    };
  }, [canvasId, open, scope, storage, storeId, undo]);

  useEffect(() => {
    if (open && storeId !== null) {
      refresh();
    }
  }, [open, refresh, storeId]);

  useEffect(() => {
    if (!checking || entries === null) {
      return;
    }
    const pending = pendingAgentUndo(scope);
    if (
      pending !== null &&
      entries.some(
        ({ changeId, undoState }) =>
          changeId === pending.changeId && undoState === "undone"
      )
    ) {
      undo(pending, false, true);
    }
  }, [checking, entries, scope, undo]);

  const show = (entry: AgentActivityEntry) => {
    const camera = controls.current;
    if (camera === null) {
      toast.info("The affected cards are unavailable.");
      return;
    }
    if (camera.show(entry.focus)) {
      onOpenChange(false);
    } else {
      toast.info("The affected cards are no longer on the canvas.");
    }
  };
  const undoMessage =
    undoing.kind === "running"
      ? "Checking and undoing the agent change…"
      : undoing.kind === "checking"
        ? "Checking Undo…"
        : undoing.kind === "saved" || undoing.kind === "refused"
          ? undoing.text
          : "";

  return (
    <>
      <div aria-live="polite" aria-relevant="additions" className="sr-only">
        {announcements.map(({ agentId, changeId, label, summary }) => (
          <div key={changeId}>
            {`${label}: ${summary}`}
            {agentId ? ` · Agent ID ending in ${agentId.slice(-6)}` : null}
          </div>
        ))}
      </div>
      <Sheet onOpenChange={onOpenChange} open={open}>
        <SheetContent
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            trigger.current?.focus();
          }}
        >
          <SheetHeader>
            <SheetTitle ref={heading} tabIndex={-1}>
              Agent activity
            </SheetTitle>
            <SheetDescription>
              {canvasTitle
                ? `Agent changes on ${canvasTitle}.`
                : "Agent changes on this canvas."}
            </SheetDescription>
          </SheetHeader>
          <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1">
            <AnimatePresence initial={false}>
              {page === null && result === null ? (
                <ExpandBlock key="loading">
                  <p
                    aria-live="polite"
                    className="text-muted-foreground text-sm"
                  >
                    Loading activity…
                  </p>
                </ExpandBlock>
              ) : entries === null ? (
                <ExpandBlock
                  className="flex flex-col items-start gap-2"
                  key="failed"
                >
                  <p className="text-muted-foreground text-sm">
                    {navigator.onLine
                      ? "Muse could not load agent activity."
                      : describeAgentRefusal("offline")}
                  </p>
                  <Button
                    onClick={() => refresh()}
                    size="sm"
                    type="button"
                    variant="outline"
                  >
                    Retry
                  </Button>
                </ExpandBlock>
              ) : entries.length === 0 ? (
                <ExpandBlock key="empty">
                  <p className="text-muted-foreground text-sm">
                    No agent changes yet.
                  </p>
                </ExpandBlock>
              ) : (
                <ExpandBlock className="flex flex-col gap-3" key="entries">
                  <ol
                    aria-label="Agent changes"
                    className="flex flex-col gap-3"
                  >
                    <AnimatePresence initial={false}>
                      {entries.map((entry) => (
                        <ExpandBlock
                          as="li"
                          className="flex flex-col gap-2 rounded-field border border-glass-border p-3"
                          key={entry.changeId}
                        >
                          <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 text-muted-foreground text-xs">
                            <bdi className="wrap-anywhere">{entry.label}</bdi>
                            <time dateTime={new Date(entry.at).toISOString()}>
                              {formatVersionTime(entry.at)}
                            </time>
                          </div>
                          <p className="text-muted-foreground text-xs">
                            {entry.agentId ? (
                              <>
                                Agent ID{" "}
                                <code className="break-all">
                                  {entry.agentId}
                                </code>
                              </>
                            ) : (
                              "Agent ID unavailable"
                            )}
                          </p>
                          <p className="text-sm">{entry.summary}</p>
                          <AnimatePresence initial={false}>
                            {entry.supersededWires.length > 0 ? (
                              <ExpandBlock key="superseded-wires">
                                <p className="text-muted-foreground text-xs">
                                  {entry.supersededWires.length === 1
                                    ? "A later canvas edit replaced this wire."
                                    : `Later canvas edits replaced ${entry.supersededWires.length} of these wires.`}
                                </p>
                              </ExpandBlock>
                            ) : null}
                          </AnimatePresence>
                          <div className="flex flex-wrap items-center gap-2">
                            <Button
                              data-agent-show=""
                              disabled={entry.focus.length === 0}
                              onClick={() => show(entry)}
                              size="sm"
                              type="button"
                              variant="outline"
                            >
                              Show
                            </Button>
                            <AnimatePresence initial={false}>
                              {entry.undoState === "available" ? (
                                <ExpandBlock key="undo">
                                  <Button
                                    aria-disabled={running || checking}
                                    className="aria-disabled:opacity-50"
                                    onBlur={(event) => {
                                      if (
                                        event.relatedTarget !== null &&
                                        event.relatedTarget !== document.body
                                      ) {
                                        focusedUndo.current = null;
                                      }
                                    }}
                                    onClick={() => {
                                      if (!(running || checking)) {
                                        undo(entry, true);
                                      }
                                    }}
                                    onFocus={(event) => {
                                      focusedUndo.current = {
                                        button: event.currentTarget,
                                        changeId: entry.changeId,
                                        row: event.currentTarget.closest("li"),
                                      };
                                    }}
                                    size="sm"
                                    type="button"
                                    variant="plain"
                                  >
                                    Undo this change
                                  </Button>
                                </ExpandBlock>
                              ) : null}
                            </AnimatePresence>
                          </div>
                          <p
                            className="text-muted-foreground text-xs"
                            data-agent-undo-state=""
                            tabIndex={-1}
                          >
                            {undoLabel(entry)}
                          </p>
                        </ExpandBlock>
                      ))}
                    </AnimatePresence>
                  </ol>
                  <AnimatePresence initial={false}>
                    {result?.kind === "ambiguous" ? (
                      <ExpandBlock
                        className="flex items-center gap-2"
                        key="refresh-failed"
                      >
                        <p className="text-muted-foreground text-sm">
                          Muse could not refresh agent activity.
                        </p>
                        <Button
                          onClick={refresh}
                          size="sm"
                          type="button"
                          variant="outline"
                        >
                          Retry
                        </Button>
                      </ExpandBlock>
                    ) : null}
                    {page?.nextCursor == null ? null : (
                      <ExpandBlock key="older">
                        <Button
                          disabled={loadingOlder}
                          onClick={loadOlder}
                          size="sm"
                          type="button"
                          variant="outline"
                        >
                          {loadingOlder
                            ? "Loading older changes…"
                            : "Load older changes"}
                        </Button>
                      </ExpandBlock>
                    )}
                  </AnimatePresence>
                </ExpandBlock>
              )}
            </AnimatePresence>
          </div>
          <p aria-live="polite" className="sr-only">
            {undoMessage}
          </p>
          <AnimatePresence initial={false}>
            {undoMessage === "" ? null : (
              <ExpandBlock key="undo-status">
                <p aria-hidden="true" className="text-sm">
                  {undoMessage}
                </p>
              </ExpandBlock>
            )}
            {checking ? (
              <ExpandBlock key="retry-undo">
                <Button
                  onClick={() => {
                    const pending = pendingAgentUndo(scope);
                    if (pending !== null) {
                      undo(pending, true);
                    }
                  }}
                  size="sm"
                  type="button"
                  variant="outline"
                >
                  Retry Undo check
                </Button>
              </ExpandBlock>
            ) : null}
          </AnimatePresence>
        </SheetContent>
      </Sheet>
    </>
  );
}
