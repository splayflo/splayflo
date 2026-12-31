import type { FlowEditorControls, SyncedFlowStorage } from "@splayflo/flow";
import {
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  ExpandBlock,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@splayflo/uikit";
import { AnimatePresence } from "motion/react";
import {
  type RefObject,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { AgentEligibilityNotice } from "./AgentEligibilityNotice";
import { agentConnectionLabel } from "./agentConnectionLabel";
import {
  type AgentManagement,
  pendingAgentManagement,
  settleAgentManagement,
} from "./agentManagement";
import { CodexConnectionSetup } from "./CodexConnectionSetup";
import type { AgentOwnerApi } from "./createAgentOwnerApi";
import { describeAgentRefusal } from "./describeAgentRefusal";
import {
  type AgentCanvasFlushStorage,
  flushAgentCanvas,
} from "./flushAgentCanvas";
import { RenameAgentDialog } from "./RenameAgentDialog";
import type {
  AgentCard,
  AgentConnection,
  AgentGrantRequest,
  AgentRole,
} from "./types";
import { useOwnerCanvasList } from "./useOwnerCanvasList";

type GrantDraft = Omit<AgentGrantRequest, "selection"> & {
  selected?: AgentCard[];
};

type Status =
  | { kind: "idle" }
  | { kind: "waiting" }
  | { kind: "checking"; action?: AgentManagement }
  | { kind: "renaming" }
  | { kind: "retry"; action: AgentManagement }
  | { kind: "error" | "saved"; text: string; action?: AgentManagement };

const ONLINE = () => navigator.onLine;
const MAX_ATTACHED_CARDS = 128;

export function ShareAgentDialog({
  api,
  canvasId,
  canvasUrl,
  initialConnectionId,
  scope,
  controls,
  open,
  onOpenChange,
  onImportPrivateCopy,
  onRecoverFromExport,
  storage,
  trigger,
}: {
  api: Pick<
    AgentOwnerApi,
    | "canvas"
    | "setGrant"
    | "grantDecision"
    | "enableLibrary"
    | "renameConnection"
    | "revokeConnection"
    | "connectionDecision"
  >;
  canvasId: string;
  initialConnectionId?: string;
  canvasUrl: string;
  scope: string;
  controls: RefObject<Pick<FlowEditorControls, "readSelection"> | null>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImportPrivateCopy?: () => void;
  onRecoverFromExport?: () => void;
  storage: AgentCanvasFlushStorage &
    Pick<SyncedFlowStorage, "readShareManifest" | "readShareSelection">;
  trigger: RefObject<HTMLButtonElement | null>;
}) {
  const [picked, setPicked] = useState(initialConnectionId ?? "");
  const [role, setRole] = useState<AgentRole | null>(null);
  const [attach, setAttach] = useState(false);
  const [previousConnections, setPreviousConnections] =
    useState<Set<string> | null>(null);
  const setupOpen = previousConnections !== null;
  const [showStatus, setShowStatus] = useState<boolean | null>(null);
  const [upgradeTarget, setUpgradeTarget] = useState<string | null>(null);
  const [editDetails, setEditDetails] = useState(false);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [link, setLink] = useState<"copied" | "uncopied" | null>(null);
  const [disconnect, setDisconnect] = useState<{
    connection: AgentConnection;
    open: boolean;
  } | null>(null);
  const disconnectTrigger = useRef<HTMLButtonElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const doneRef = useRef<HTMLButtonElement>(null);
  const flight = useRef(false);
  const retryDraft = useRef<GrantDraft | null>(null);
  const attachId = useId();
  const setupId = useId();
  const editDetailsId = useId();
  const statusId = useId();
  const read = useCallback(
    (signal: AbortSignal) => api.canvas(canvasId, signal),
    [api, canvasId]
  );
  const { result, refresh } = useOwnerCanvasList({
    active: open,
    canvasId,
    read,
  });
  const access = result?.kind === "ok" ? result.value : null;
  const connection =
    picked === ""
      ? access?.connections[0]
      : access?.connections.find(({ id }) => id === picked);
  const linkedConnection =
    initialConnectionId !== undefined && picked === initialConnectionId;
  const paused = access?.setup === null;
  const connected =
    connection !== undefined &&
    (showStatus ?? (linkedConnection || access?.connections.length === 1)) &&
    (connection.libraryAccess === true || (linkedConnection && paused));
  // The server lists newest first. A refresh must never move a draft grant
  // or rename to a recently connected agent.
  useEffect(() => {
    if (open && !picked && connection) {
      setPicked(connection.id);
    }
  }, [open, picked, connection]);
  const pickConnection = useCallback((id: string) => {
    setPicked(id);
    setShowStatus(false);
    setUpgradeTarget(null);
    setPreviousConnections(null);
    setEditDetails(false);
    setRole(null);
    setAttach(false);
    setLink(null);
    retryDraft.current = null;
    setStatus({ kind: "idle" });
  }, []);
  useEffect(() => {
    if (!open) {
      setShowStatus(null);
      setEditDetails(false);
      setRole(null);
      setAttach(false);
      setPreviousConnections(null);
      setUpgradeTarget(null);
      setLink(null);
      setStatus({ kind: "idle" });
      retryDraft.current = null;
    }
  }, [open]);
  useEffect(() => {
    if (
      open &&
      upgradeTarget &&
      access?.connections.some(
        (item) => item.id === upgradeTarget && item.libraryAccess
      )
    ) {
      pickConnection(upgradeTarget);
      setShowStatus(true);
    }
  }, [access, open, pickConnection, upgradeTarget]);
  useEffect(() => {
    if (connected && open) {
      doneRef.current?.focus();
    }
  }, [connected, open]);
  const busy =
    status.kind === "waiting" ||
    status.kind === "checking" ||
    status.kind === "renaming";
  const unresolved = status.kind === "retry";
  const locked = busy || unresolved;
  useEffect(() => {
    if (!(access && previousConnections && open) || locked) {
      return;
    }
    const added = access.connections.filter(
      (item) => !previousConnections.has(item.id)
    );
    if (added.length === 1 && added[0]) {
      pickConnection(added[0].id);
      setShowStatus(added[0].libraryAccess === true);
      titleRef.current?.focus();
    }
  }, [access, previousConnections, locked, open, pickConnection]);
  const currentGrant = access?.grants.find(
    ({ connectionId }) => connectionId === connection?.id
  );
  const displayedRole = role ?? currentGrant?.role ?? "view";

  // Only an unsent draft can be discarded. A submitted request must still
  // reconcile by its original ID, even after its grant revision changes.
  const discardDraft = () => {
    if (retryDraft.current !== null) {
      retryDraft.current = null;
      setStatus({ kind: "idle" });
    }
  };
  useLayoutEffect(() => {
    const draft = retryDraft.current;
    if (draft === null || status.kind !== "error") {
      return;
    }
    if (
      !access ||
      connection?.id !== draft.connectionId ||
      connection.libraryAccess ||
      (access.grantRevisions[draft.connectionId] ?? 0) !==
        draft.expectedRevision ||
      (draft.role !== null && access.eligibility !== "eligible") ||
      (draft.role === "edit" && !access.editEnabled)
    ) {
      retryDraft.current = null;
      setStatus({ kind: "error", text: describeAgentRefusal("stale_grant") });
    }
  }, [access, connection, status]);

  const copyLink = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(canvasUrl);
      setLink("copied");
    } catch {
      setLink("uncopied");
    }
  }, [canvasUrl]);

  const settle = useCallback(
    async (action: AgentManagement, retry: boolean) => {
      setStatus({ kind: "checking", action });
      const outcome = await settleAgentManagement({
        action,
        api,
        canvasId,
        scope,
        retry,
      });
      if (outcome.kind === "ambiguous") {
        setStatus({
          kind: "retry",
          action: pendingAgentManagement(scope) ?? action,
        });
        return;
      }
      if (outcome.kind === "refused") {
        setStatus({
          kind: "error",
          action,
          text: describeAgentRefusal(outcome.code),
        });
        refresh();
        return;
      }
      setRole(null);
      setAttach(false);
      setStatus({
        kind: "saved",
        action,
        text:
          action.kind === "disconnect"
            ? "Connection disconnected from all canvases."
            : action.body.role === null
              ? "Canvas access revoked."
              : "Access saved.",
      });
      refresh();
    },
    [api, canvasId, refresh, scope]
  );

  const run = useCallback((work: () => Promise<void>) => {
    if (flight.current) {
      return;
    }
    flight.current = true;
    work()
      .catch(() => {
        setStatus({
          kind: "error",
          text: "Muse could not complete this request. Try again.",
        });
      })
      .finally(() => {
        flight.current = false;
      });
  }, []);

  const recoverManagement = open && !connected && access !== null;
  useEffect(() => {
    if (!recoverManagement) {
      return;
    }
    const action = pendingAgentManagement(scope);
    if (action !== null) {
      run(() => settle(action, false));
    }
  }, [recoverManagement, run, scope, settle]);

  const rename = (id: string, label: string) =>
    run(async () => {
      setStatus({ kind: "renaming" });
      retryDraft.current = null;
      const response = await api.renameConnection(id, label);
      if (response.kind === "ok") {
        setStatus({ kind: "saved", text: "Agent renamed." });
      } else {
        setStatus({
          kind: "error",
          text:
            response.kind === "refused"
              ? describeAgentRefusal(response.code)
              : "Muse could not confirm the name. Check the agent and try again.",
        });
      }
      refresh();
    });

  const submit = (draft: GrantDraft) =>
    run(async () => {
      retryDraft.current = null;
      const { selected, ...body } = draft;
      let selection: AgentGrantRequest["selection"];
      if (body.role !== null) {
        setStatus({ kind: "waiting" });
        const failure = await flushAgentCanvas(storage, canvasId, ONLINE, {
          includeListing: true,
        });
        if (failure !== null) {
          retryDraft.current = draft;
          setStatus({ kind: "error", text: describeAgentRefusal(failure) });
          return;
        }
        const manifest = await storage
          .readShareManifest?.(canvasId)
          .catch(() => null);
        if (manifest == null) {
          retryDraft.current = draft;
          setStatus({
            kind: "error",
            text: describeAgentRefusal("unconfirmed_canvas"),
          });
          return;
        }
        if (selected !== undefined) {
          const proof = await storage
            .readShareSelection?.(canvasId, selected)
            .catch(() => null);
          if (proof === undefined || proof === null) {
            setStatus({
              kind: "error",
              text: describeAgentRefusal("stale_selection"),
            });
            return;
          }
          selection = proof;
        }
      } else if (!ONLINE()) {
        retryDraft.current = draft;
        setStatus({ kind: "error", text: describeAgentRefusal("offline") });
        return;
      }
      await settle(
        {
          kind: "grant",
          body: { ...body, ...(selection === undefined ? {} : { selection }) },
        },
        false
      );
    });

  const change = (
    next: AgentRole | null,
    selection: "current" | "clear" | "keep"
  ) => {
    if (access === null || connection === undefined) {
      return;
    }
    setLink(null);
    const selected =
      selection === "current"
        ? (controls.current?.readSelection() ?? null)
        : selection === "clear"
          ? []
          : undefined;
    if (
      selected === null ||
      (selection === "current" && selected?.length === 0)
    ) {
      setStatus({
        kind: "error",
        text: "Select one or more cards on the canvas and try again.",
      });
      return;
    }
    if (selected !== undefined && selected.length > MAX_ATTACHED_CARDS) {
      setStatus({
        kind: "error",
        text: `Select up to ${MAX_ATTACHED_CARDS} cards before attaching them.`,
      });
      return;
    }
    submit({
      connectionId: connection.id,
      expectedRevision: access.grantRevisions[connection.id] ?? 0,
      requestId: crypto.randomUUID(),
      role: next,
      selected,
    });
  };

  const closeFocus = (event: Event) => {
    event.preventDefault();
    trigger.current?.focus();
  };
  const syncStatus = navigator.onLine
    ? "Loading agent access…"
    : describeAgentRefusal("offline");
  const action = "action" in status ? status.action : undefined;
  const targetId =
    action?.kind === "grant" ? action.body.connectionId : action?.connectionId;
  const targetName = access?.connections.find(
    ({ id }) => id === targetId
  )?.label;
  const operation =
    action?.kind === "disconnect"
      ? "Disconnect from all canvases"
      : action?.body.role === null
        ? "Revoke canvas access"
        : action?.body.role === "edit"
          ? "Grant Edit"
          : "Grant View";
  const message = connected
    ? ""
    : status.kind === "waiting"
      ? "Waiting for canvas to sync…"
      : status.kind === "renaming"
        ? "Saving agent name…"
        : status.kind === "retry"
          ? "Unconfirmed. Retrying may send this request again."
          : status.kind === "checking"
            ? "Checking access…"
            : status.kind === "error" || status.kind === "saved"
              ? status.text
              : "";
  const statusText =
    message && targetId
      ? `${operation} · ${targetName ? `${targetName} · ` : ""}Agent ID ${targetId}. ${message}`
      : message;
  const canShare = access?.eligibility === "eligible";
  const closeDisconnect = () =>
    setDisconnect((previous) =>
      previous === null ? null : { ...previous, open: false }
    );

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto"
        onCloseAutoFocus={closeFocus}
      >
        <DialogHeader>
          <DialogTitle ref={titleRef} tabIndex={-1}>
            {connected
              ? paused
                ? "Agent access is unavailable"
                : "Codex is connected"
              : "Agent connections"}
          </DialogTitle>
          <DialogDescription>
            {connected
              ? paused
                ? "Muse has paused agent access. Your connection is saved."
                : "Return to your chat and ask for a synced canvas by name."
              : "Each agent has its own access. Paid runs require separate permission."}
          </DialogDescription>
        </DialogHeader>
        <AnimatePresence initial={false}>
          {result === null ? (
            <ExpandBlock key="loading">
              <p aria-live="polite" className="text-muted-foreground text-sm">
                {syncStatus}
              </p>
            </ExpandBlock>
          ) : access === null ? (
            <ExpandBlock
              className="flex flex-col items-start gap-3"
              key="failed"
            >
              <p className="text-sm">
                {navigator.onLine
                  ? describeAgentRefusal(
                      result.kind === "refused" ? result.code : "failed"
                    )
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
          ) : connection === undefined ? (
            <ExpandBlock key="setup">
              {picked ? (
                <div className="flex flex-col items-start gap-2">
                  <p className="text-sm">
                    This connection is unavailable for the signed-in account.
                  </p>
                  <Button
                    onClick={() => pickConnection("")}
                    type="button"
                    variant="plain"
                  >
                    Manage connections
                  </Button>
                </div>
              ) : (
                <CodexConnectionSetup refresh={refresh} setup={access.setup} />
              )}
            </ExpandBlock>
          ) : connected ? (
            <ExpandBlock className="flex flex-col gap-3" key="connected">
              <p className="wrap-anywhere text-sm">
                <bdi>{connection.label}</bdi> · Agent ID{" "}
                <code className="text-xs">{connection.id}</code>
              </p>
              <DialogFooter>
                {linkedConnection ? null : (
                  <Button
                    onClick={() => {
                      titleRef.current?.focus();
                      setShowStatus(false);
                    }}
                    type="button"
                    variant="plain"
                  >
                    Manage connections
                  </Button>
                )}
                <Button
                  onClick={() => onOpenChange(false)}
                  ref={doneRef}
                  type="button"
                >
                  Done
                </Button>
              </DialogFooter>
            </ExpandBlock>
          ) : (
            <ExpandBlock className="flex flex-col gap-4" key="connections">
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm">Agent</span>
                  <RenameAgentDialog
                    connection={connection}
                    disabled={locked || paused}
                    key={connection.id}
                    onSave={(label) => rename(connection.id, label)}
                  />
                </div>
                {linkedConnection ? (
                  <span className="wrap-anywhere text-sm">
                    {agentConnectionLabel(connection)}
                  </span>
                ) : (
                  <Select
                    disabled={locked}
                    onValueChange={pickConnection}
                    value={connection.id}
                  >
                    <SelectTrigger
                      aria-label="Agent connection"
                      className="w-full"
                    >
                      <span className="min-w-0 flex-1 truncate text-left">
                        <SelectValue>
                          <bdi>{connection.label}</bdi>
                        </SelectValue>
                      </span>
                      <code>{connection.id.slice(-6)}</code>
                    </SelectTrigger>
                    <SelectContent
                      className="w-(--radix-select-trigger-width)"
                      position="popper"
                    >
                      {access.connections.map((item) => (
                        <SelectItem key={item.id} value={item.id}>
                          <span className="wrap-anywhere">
                            {agentConnectionLabel(item)}
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
                <p className="text-muted-foreground text-xs">
                  Agent ID <code className="break-all">{connection.id}</code>
                </p>
                <p className="text-muted-foreground text-xs">
                  {paused
                    ? "Agent access is paused on this Muse server."
                    : connection.libraryAccess
                      ? "Library access includes every synced canvas, including future canvases."
                      : "This agent can access only the canvases you share with it."}
                </p>
              </div>
              <AnimatePresence initial={false}>
                {!linkedConnection && access.grants.length > 0 ? (
                  <ExpandBlock key="active-access">
                    <ul
                      aria-label="Active agent access"
                      className="flex flex-col gap-1 text-sm"
                    >
                      <AnimatePresence initial={false}>
                        {access.connections.flatMap((item) => {
                          const grant = access.grants.find(
                            ({ connectionId }) => connectionId === item.id
                          );
                          return grant === undefined
                            ? []
                            : [
                                <ExpandBlock
                                  as="li"
                                  className="flex flex-wrap justify-between gap-x-3"
                                  key={grant.id}
                                >
                                  <span className="wrap-anywhere">
                                    {agentConnectionLabel(item)}
                                  </span>
                                  <span className="text-muted-foreground">
                                    {grant.role === "edit" ? "Edit" : "View"} ·{" "}
                                    {grant.selection.length} attached
                                  </span>
                                </ExpandBlock>,
                              ];
                        })}
                      </AnimatePresence>
                    </ul>
                  </ExpandBlock>
                ) : null}
              </AnimatePresence>
              <AnimatePresence initial={false}>
                {connection.libraryAccess && canShare ? null : canShare ? (
                  <ExpandBlock className="flex flex-col gap-3" key="role">
                    <p className="wrap-anywhere text-sm">
                      Access to{" "}
                      <bdi className="font-medium">
                        {access.title || "this canvas"}
                      </bdi>
                    </p>
                    <Select
                      disabled={locked}
                      onValueChange={(next) => {
                        if (next === "view" || next === "edit") {
                          discardDraft();
                          setRole(next);
                        }
                      }}
                      value={displayedRole}
                    >
                      <SelectTrigger
                        aria-label="Access role"
                        className="w-full"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="view">View</SelectItem>
                        <SelectItem disabled={!access.editEnabled} value="edit">
                          Edit
                        </SelectItem>
                      </SelectContent>
                    </Select>
                    <p className="text-muted-foreground text-sm">
                      View includes all cards, prompts, wires and supported
                      media.
                      {access.editEnabled
                        ? " Edit also allows changes to supported cards, prompts and wires."
                        : " Editing is disabled on this server."}
                    </p>
                    <div className="flex items-start gap-2">
                      <Checkbox
                        checked={attach}
                        disabled={locked}
                        id={attachId}
                        onCheckedChange={(checked) => {
                          discardDraft();
                          setAttach(checked === true);
                        }}
                      />
                      <label className="text-sm" htmlFor={attachId}>
                        Attach the cards selected on the canvas
                      </label>
                    </div>
                    <DialogFooter>
                      <AnimatePresence initial={false}>
                        {currentGrant?.selection.length ? (
                          <ExpandBlock key="clear-attached">
                            <Button
                              disabled={locked}
                              onClick={() => change(currentGrant.role, "clear")}
                              type="button"
                              variant="plain"
                            >
                              Clear attached cards
                            </Button>
                          </ExpandBlock>
                        ) : null}
                      </AnimatePresence>
                      <Button
                        disabled={
                          locked ||
                          (displayedRole === "edit" && !access.editEnabled)
                        }
                        onClick={() =>
                          change(displayedRole, attach ? "current" : "keep")
                        }
                        type="button"
                      >
                        {currentGrant === undefined
                          ? "Share canvas"
                          : "Save access"}
                      </Button>
                    </DialogFooter>
                  </ExpandBlock>
                ) : linkedConnection ? (
                  <ExpandBlock key="linked-ineligible">
                    <p className="text-muted-foreground text-sm">
                      This canvas is unavailable for individual sharing. Open a
                      supported canvas and choose Agent connections to grant
                      View or Edit.
                    </p>
                  </ExpandBlock>
                ) : (
                  <ExpandBlock
                    className="flex flex-col items-start gap-2"
                    key={connection.libraryAccess ? "library" : "canvas"}
                  >
                    {connection.libraryAccess ? (
                      <Button
                        aria-controls={editDetailsId}
                        aria-expanded={editDetails}
                        onClick={() => setEditDetails(!editDetails)}
                        size="sm"
                        type="button"
                        variant="plain"
                      >
                        Check editing on this canvas
                      </Button>
                    ) : null}
                    <div
                      id={connection.libraryAccess ? editDetailsId : undefined}
                    >
                      <AnimatePresence initial={false}>
                        {!connection.libraryAccess || editDetails ? (
                          <ExpandBlock key="eligibility">
                            <AgentEligibilityNotice
                              disabled={locked}
                              eligibility={access.eligibility}
                              libraryConnected={access.connections.some(
                                (item) => item.libraryAccess
                              )}
                              onImportPrivateCopy={onImportPrivateCopy}
                              onRecoverFromExport={onRecoverFromExport}
                              refresh={refresh}
                            />
                          </ExpandBlock>
                        ) : null}
                      </AnimatePresence>
                    </div>
                  </ExpandBlock>
                )}
              </AnimatePresence>
              {linkedConnection ? null : (
                <div className="flex flex-wrap gap-2">
                  <AnimatePresence initial={false}>
                    {connection.libraryAccess ||
                    currentGrant === undefined ? null : (
                      <ExpandBlock
                        className="flex flex-wrap gap-2"
                        key="grant-actions"
                      >
                        <Button
                          disabled={locked}
                          onClick={copyLink}
                          size="sm"
                          type="button"
                          variant="plain"
                        >
                          Copy canvas link
                        </Button>
                        <Button
                          disabled={locked}
                          onClick={() => change(null, "keep")}
                          size="sm"
                          type="button"
                          variant="outline"
                        >
                          Revoke canvas access
                        </Button>
                      </ExpandBlock>
                    )}
                  </AnimatePresence>
                  <Button
                    disabled={locked}
                    onClick={() => setDisconnect({ connection, open: true })}
                    ref={disconnectTrigger}
                    size="sm"
                    type="button"
                    variant="plain"
                  >
                    Disconnect client
                  </Button>
                </div>
              )}
              <AnimatePresence initial={false}>
                {connection.libraryAccess || paused ? null : (
                  <ExpandBlock
                    className="flex flex-col items-start gap-2 border-glass-border border-t pt-3"
                    key="library-upgrade"
                  >
                    <p className="text-muted-foreground text-xs">
                      Library access lets this agent open every synced canvas,
                      including future canvases, and edit supported canvases
                      when editing is enabled. To revoke it, disconnect the
                      agent.
                    </p>
                    <Button
                      disabled={locked}
                      onClick={() =>
                        run(async () => {
                          setStatus({ kind: "checking" });
                          const response = await api.enableLibrary(
                            connection.id
                          );
                          setUpgradeTarget(
                            response.kind === "refused" ? null : connection.id
                          );
                          setStatus(
                            response.kind === "ok"
                              ? {
                                  kind: "idle",
                                }
                              : {
                                  kind: "error",
                                  text:
                                    response.kind === "refused"
                                      ? describeAgentRefusal(response.code)
                                      : "Muse could not confirm the change. Check the connection and try again.",
                                }
                          );
                          refresh();
                        })
                      }
                      size="sm"
                      type="button"
                      variant="outline"
                    >
                      Allow library access
                    </Button>
                  </ExpandBlock>
                )}
              </AnimatePresence>
              <AnimatePresence initial={false}>
                {linkedConnection || access.setup === null ? null : (
                  <ExpandBlock key="additional-client">
                    <Button
                      aria-controls={setupId}
                      aria-expanded={setupOpen}
                      disabled={locked}
                      onClick={() =>
                        setPreviousConnections(
                          previousConnections
                            ? null
                            : new Set(access.connections.map((item) => item.id))
                        )
                      }
                      size="sm"
                      type="button"
                      variant="plain"
                    >
                      Connect or reconnect
                    </Button>
                    <div id={setupId}>
                      <AnimatePresence initial={false}>
                        {setupOpen ? (
                          <ExpandBlock
                            className="pt-2"
                            key="additional-client-instructions"
                          >
                            <CodexConnectionSetup
                              refresh={refresh}
                              setup={access.setup}
                            />
                          </ExpandBlock>
                        ) : null}
                      </AnimatePresence>
                    </div>
                  </ExpandBlock>
                )}
              </AnimatePresence>
            </ExpandBlock>
          )}
        </AnimatePresence>
        <AnimatePresence initial={false}>
          {link === null ? null : (
            <ExpandBlock className="flex flex-col gap-2" key="canvas-link">
              <p aria-live="polite" className="text-sm">
                {link === "copied"
                  ? "Canvas link copied."
                  : "Clipboard access failed. Copy the canvas link below."}
              </p>
              <div className="flex items-center gap-2">
                <Input aria-label="Canvas link" readOnly value={canvasUrl} />
                <Button
                  onClick={() => copyLink()}
                  size="sm"
                  type="button"
                  variant="outline"
                >
                  Copy again
                </Button>
              </div>
            </ExpandBlock>
          )}
        </AnimatePresence>
        <p aria-live="polite" className="sr-only" id={statusId}>
          {statusText}
        </p>
        <AnimatePresence initial={false}>
          {statusText === "" ? null : (
            <ExpandBlock key="management-status">
              <p aria-hidden="true" className="wrap-anywhere text-sm">
                {statusText}
              </p>
            </ExpandBlock>
          )}
          {recoverManagement && unresolved ? (
            <ExpandBlock key="retry-check">
              <Button
                aria-describedby={statusId}
                onClick={() => {
                  const action = pendingAgentManagement(scope);
                  if (action === null) {
                    // The dialog that sent the request settled after this
                    // one opened. Read the result without sending it again.
                    setStatus({ kind: "idle" });
                    refresh();
                  } else if (action === status.action) {
                    run(() => settle(action, true));
                  } else {
                    setStatus({ kind: "retry", action });
                  }
                }}
                size="sm"
                type="button"
                variant="outline"
              >
                Retry access check
              </Button>
            </ExpandBlock>
          ) : recoverManagement && retryDraft.current !== null ? (
            <ExpandBlock key="retry-save">
              <Button
                onClick={() => {
                  if (retryDraft.current !== null) {
                    submit(retryDraft.current);
                  }
                }}
                size="sm"
                type="button"
                variant="outline"
              >
                Retry
              </Button>
            </ExpandBlock>
          ) : null}
        </AnimatePresence>
        <Dialog
          onOpenChange={(next) => {
            if (!next) {
              closeDisconnect();
            }
          }}
          open={disconnect?.open === true}
        >
          <DialogContent
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              if (disconnectTrigger.current?.disabled === false) {
                disconnectTrigger.current.focus();
              } else {
                titleRef.current?.focus();
              }
            }}
          >
            <DialogHeader>
              <DialogTitle>
                Disconnect{" "}
                <bdi className="wrap-anywhere">
                  {disconnect?.connection.label}
                </bdi>
                ?
              </DialogTitle>
              <DialogDescription>
                Agent ID{" "}
                <code className="break-all">{disconnect?.connection.id}</code>
              </DialogDescription>
              <p className="text-sm">
                This agent loses access to every canvas. Its past edits stay in
                Agent activity.
              </p>
            </DialogHeader>
            <DialogFooter>
              <Button onClick={closeDisconnect} type="button" variant="plain">
                Cancel
              </Button>
              <Button
                onClick={() => {
                  const connectionId = disconnect?.open
                    ? disconnect.connection.id
                    : undefined;
                  closeDisconnect();
                  if (connectionId !== undefined) {
                    setLink(null);
                    run(() =>
                      ONLINE()
                        ? settle(
                            {
                              kind: "disconnect",
                              requestId: crypto.randomUUID(),
                              connectionId,
                            },
                            false
                          )
                        : Promise.resolve(
                            setStatus({
                              kind: "error",
                              text: describeAgentRefusal("offline"),
                            })
                          )
                    );
                  }
                }}
                type="button"
              >
                Disconnect
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </DialogContent>
    </Dialog>
  );
}
