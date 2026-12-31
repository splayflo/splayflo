import { useStore } from "@nanostores/react";
import { downloadBlob, type SyncedFlowStorage } from "@splayflo/flow";
import { MIME_EXTENSIONS } from "@splayflo/sync";
import {
  AnimatePresence,
  AudioPlayer,
  Button,
  CanvasNotice,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  ExpandBlock,
  formatDuration,
} from "@splayflo/uikit";
import {
  type GenerationAction,
  generationRecoveryActions,
} from "@splayflo/wire";
import * as React from "react";
import type { createMuseGenerationTransport } from "@/components/Flow/generation/createMuseGenerationTransport";
import type { GenerationAttentionEntry } from "@/components/Flow/generation/generationResourceReplies";
import type { MuseGenerationOpen } from "@/events/types";
import { createMuseMediaRemote } from "@/flowStorage/createMuseMediaRemote";
import {
  museGenerationTransport,
  museStorage,
} from "@/flowStorage/museStorage";
import { reloadWhenOnline } from "@/session/reloadWhenOnline";
import {
  type AttentionResult,
  readAttentionBatch,
  readAttentionResult,
} from "./readAttentionResult";

type Transport = Pick<
  ReturnType<typeof createMuseGenerationTransport>,
  | "$state"
  | "attention"
  | "enqueueAction"
  | "listen"
  | "markKnown"
  | "read"
  | "session"
  | "text"
> &
  Partial<
    Pick<
      ReturnType<typeof createMuseGenerationTransport>,
      "recoverSuno" | "sunoRecoverySession"
    >
  >;
type Outbox = SyncedFlowStorage["generation"]["outbox"];
type DiscardLocal = SyncedFlowStorage["generation"]["discardDiagnostic"];
type LocalCopy = Parameters<DiscardLocal>[1];
type LocalDiagnostics = Awaited<
  ReturnType<NonNullable<Awaited<ReturnType<Outbox>>["listDiagnostics"]>>
>;
type LocalListing = { scope: MuseGenerationOpen; entries: LocalCopy[] };
type Listing = {
  scope: MuseGenerationOpen;
  entries: GenerationAttentionEntry[];
  next: string | null;
};
type Menu = { label: string; onSelect: () => void };
const AttentionMenu = React.createContext<{
  menu: Menu | null;
  upgradeRequired: boolean;
  sunoRecovery: boolean;
}>({ menu: null, upgradeRequired: false, sunoRecovery: false });

export function useGenerationAttentionMenu() {
  return React.useContext(AttentionMenu).menu;
}

export function GenerationUpgradeNotice({
  inline = false,
}: {
  inline?: boolean;
}) {
  const { upgradeRequired, sunoRecovery } = React.useContext(AttentionMenu);
  const notice = upgradeRequired ? (
    <CanvasNotice
      action={{ label: "Reload Muse", onClick: () => reloadWhenOnline() }}
    >
      {sunoRecovery
        ? "New runs are unavailable in this mode. You can recover accepted Suno runs."
        : "Update Muse to resume generation. Recovery is read-only and your local changes are kept on this device."}
    </CanvasNotice>
  ) : null;

  // A canvas floats its notices. On the index screen this row moves the card.
  if (!inline) {
    return notice;
  }
  return (
    <AnimatePresence initial={false}>
      {notice === null ? null : (
        <ExpandBlock
          className="flex justify-center px-4 pt-4"
          containerClassName="shrink-0"
          key="upgrade"
        >
          {notice}
        </ExpandBlock>
      )}
    </AnimatePresence>
  );
}

function describe(entry: GenerationAttentionEntry) {
  const diagnostic = isSunoAttention(entry)
    ? (entry.diagnostic ?? entry.recoveryDiagnostic)
    : (entry.recoveryDiagnostic ?? entry.diagnostic);
  switch (diagnostic) {
    case "suno_submission_unknown":
      return "Kie may have accepted this request and charged credits. Muse has no task ID to check.";
    case "suno_result_expired":
      return "The missing Suno files have expired. You can still download any takes saved in Muse.";
    case "suno_untrusted_origin":
      return "Kie returned an audio file from an unverified location.";
    case "suno_take_invalid":
    case "suno_manifest_invalid":
    case "suno_take_content_conflict":
    case "suno_take_identity_conflict":
      return "Kie returned corrupt or inconsistent audio.";
    case "suno_manifest_limit":
    case "suno_audio_byte_limit":
      return "Kie returned more audio than Muse could retain.";
    case "target_gone":
      if (isSunoAttention(entry)) {
        return "The original version, node, or canvas is gone. Download any retained takes here.";
      }
      break;
    case "history_unreadable":
      if (isSunoAttention(entry)) {
        return entry.canRetryResult
          ? "Muse could not attach the files to the original History version. Restore access to that History, then retry the result."
          : "Muse could not attach the files to the original History version. You can download any retained takes here.";
      }
      break;
    case "suno_partial_result":
    case "suno_result_unavailable":
      return "Some audio takes could not be saved.";
    default:
      break;
  }
  if (entry.execution === "failed") {
    return entry.diagnostic === "recipe_unreadable"
      ? "Muse could not read the saved request. Start a new run to try again."
      : "The generation failed.";
  }
  if (entry.diagnostic === "kie_status_unavailable") {
    return "Muse could not confirm the status of the Kie task. Check again to resume looking for its result.";
  }
  if (entry.delivery === "target_gone") {
    return "The original node or canvas is gone.";
  }
  if (
    entry.execution === "submission_unknown" ||
    entry.execution === "result_unknown"
  ) {
    return "The server could not confirm the result.";
  }
  return "The result could not be saved.";
}

function isSunoAttention(entry: GenerationAttentionEntry) {
  return (
    entry.audioTakes !== undefined ||
    entry.diagnostic?.startsWith("suno_") === true ||
    (entry.runId.startsWith("aj_") &&
      (entry.canCheckAgain !== undefined || entry.canRetryResult !== undefined))
  );
}

function missingTakeReason(diagnostic: string | undefined) {
  switch (diagnostic) {
    case "suno_untrusted_origin":
      return "Download location could not be verified.";
    case "suno_take_invalid":
    case "suno_take_content_conflict":
    case "suno_take_identity_conflict":
      return "File is invalid or inconsistent.";
    case "suno_result_expired":
      return "File has expired.";
    case "suno_take_filing_blocked":
      return "File could not be saved.";
    default:
      return "File is unavailable.";
  }
}

function localKey({ batchId, commandId }: LocalCopy) {
  return JSON.stringify([batchId, commandId]);
}

function localCopies(
  { commands, stages }: LocalDiagnostics,
  scope: MuseGenerationOpen
): LocalCopy[] {
  const copies = new Map<string, LocalCopy>();
  for (const command of commands) {
    if (command.personId !== scope.personId || command.world !== scope.world) {
      continue;
    }
    const copy = {
      batchId: command.batchId,
      ...(command.operation === "action"
        ? { commandId: command.action.commandId }
        : {}),
      command,
      stage: null,
    };
    copies.set(localKey(copy), copy);
  }
  for (const stage of stages) {
    if (stage.personId !== scope.personId || stage.world !== scope.world) {
      continue;
    }
    const copy = {
      batchId: stage.batchId,
      commandId: stage.commandId,
      command: null,
      stage,
    };
    const key = localKey(copy);
    const command = copies.get(key)?.command ?? null;
    copies.set(key, { ...copy, command });
  }
  return [...copies.values()];
}

function describeLocal({ command, stage }: LocalCopy) {
  if (command?.retryAt === null && command.lastDiagnostic === "target_gone") {
    return "The original card is gone or has been replaced.";
  }
  if (
    command?.retryAt === null &&
    command.lastDiagnostic === "input_not_saved"
  ) {
    return "This device no longer has the original input files for this command.";
  }
  if (
    command?.retryAt === null &&
    (command.lastDiagnostic === "target_not_synced" ||
      command.lastDiagnostic === "target_not_saved")
  ) {
    return "Muse could not verify the original canvas or node.";
  }
  if (command?.retryAt === null && command.lastDiagnostic === "store_reset") {
    return "The server's generation store changed before Muse could confirm this command.";
  }
  const reason =
    stage?.reason ??
    (command?.readiness.phase === "uncertain"
      ? command.readiness.reason
      : null);
  switch (reason) {
    case "legacy_conflict":
      return "Muse found conflicting copies of this command.";
    case "legacy_copy_unverified":
      return "Muse could not verify the saved copy of this command.";
    case "legacy_retirement_unproven":
      return "Muse could not confirm that the older copy stopped sending.";
    case "legacy_source_reappeared":
      return "An older build saved another copy of this command.";
    default:
      return stage?.missingInputIds?.length
        ? "Muse is missing one or more original input files."
        : "This device is still verifying the saved command.";
  }
}

function RetainedPreview({ result }: { result: AttentionResult }) {
  const [preview, setPreview] = React.useState<{
    blob: Blob;
    src: string;
  } | null>(null);
  const { blob, name, text } = result;
  React.useEffect(() => {
    if (text !== undefined || !Object.hasOwn(MIME_EXTENSIONS, blob.type)) {
      return;
    }
    const src = URL.createObjectURL(blob);
    setPreview({ blob, src });
    return () => URL.revokeObjectURL(src);
  }, [blob, text]);
  if (text !== undefined) {
    return (
      <pre className="whitespace-pre-wrap break-words text-sm">{text}</pre>
    );
  }
  const src = preview?.blob === blob ? preview.src : undefined;
  return (
    <>
      <p className="break-all text-sm">
        {name} · {blob.size.toLocaleString()} bytes
      </p>
      {src === undefined ? null : blob.type.startsWith("image/") ? (
        <img
          alt="Retained generation result"
          className="h-48 w-full rounded-md object-contain"
          height={192}
          src={src}
          width={320}
        />
      ) : blob.type.startsWith("audio/") ? (
        <AudioPlayer src={src} />
      ) : blob.type.startsWith("video/") ? (
        <video
          aria-label="Retained generation result"
          className="max-h-64 w-full rounded-md"
          controls
          preload="metadata"
          src={src}
        >
          <track
            kind="captions"
            label="Captions"
            src="data:text/vtt,WEBVTT"
            srcLang="en"
          />
        </video>
      ) : null}
    </>
  );
}

export function GenerationAttention({
  children,
  transport = museGenerationTransport,
  outbox = museStorage.generation.outbox,
  discardLocal = museStorage.generation.discardDiagnostic,
  mediaFor = createMuseMediaRemote,
  download = downloadBlob,
}: React.PropsWithChildren<{
  transport?: Transport;
  outbox?: Outbox;
  discardLocal?: DiscardLocal;
  mediaFor?: typeof createMuseMediaRemote;
  download?: typeof downloadBlob;
}>) {
  const state = useStore(transport.$state);
  const scope =
    state.kind === "reconnecting" || state.scope.signal.aborted
      ? null
      : state.scope;
  const [open, setOpen] = React.useState(false);
  const [listing, setListing] = React.useState<Listing | null>(null);
  const [localListing, setLocalListing] = React.useState<LocalListing | null>(
    null
  );
  const [localReadFailed, setLocalReadFailed] =
    React.useState<MuseGenerationOpen | null>(null);
  const [confirmingLocal, setConfirmingLocal] = React.useState<{
    scope: MuseGenerationOpen;
    entry: LocalCopy;
  } | null>(null);
  const [failed, setFailed] = React.useState<MuseGenerationOpen | null>(null);
  const [selected, setSelected] = React.useState<{
    scope: MuseGenerationOpen;
    runId: string;
    result: AttentionResult;
  } | null>(null);
  const [feedback, setFeedback] = React.useState<{
    scope: MuseGenerationOpen;
    message: string;
    local?: true;
  } | null>(null);
  const [working, setWorking] = React.useState<MuseGenerationOpen | null>(null);
  const request = React.useRef<AbortController | null>(null);
  const localRequest = React.useRef(0);
  const returnFocus = React.useRef<HTMLElement | null>(null);
  const returnLocalFocus = React.useRef<HTMLButtonElement | null>(null);
  const attentionStatus = React.useRef<HTMLDivElement | null>(null);
  const current = listing?.scope === scope ? listing : null;
  const local = localListing?.scope === scope ? localListing.entries : [];
  const confirming =
    confirmingLocal?.scope === scope ? confirmingLocal.entry : null;
  const result = selected?.scope === scope ? selected : null;
  const message = feedback?.scope === scope ? feedback.message : null;
  const ownsScope = React.useCallback(
    (candidate: MuseGenerationOpen) => {
      const active = transport.$state.get();
      return (
        active.kind !== "reconnecting" &&
        active.scope === candidate &&
        !candidate.signal.aborted
      );
    },
    [transport]
  );
  const refreshLocal = React.useCallback(
    async (session: MuseGenerationOpen) => {
      if (!ownsScope(session)) {
        return;
      }
      const sequence = ++localRequest.current;
      try {
        const owner = await outbox();
        if (
          owner.personId !== session.personId ||
          owner.signal.aborted ||
          !ownsScope(session)
        ) {
          return;
        }
        const diagnostics = await owner.listDiagnostics?.(session.world);
        if (
          sequence === localRequest.current &&
          ownsScope(session) &&
          !owner.signal.aborted
        ) {
          setLocalReadFailed(null);
          setLocalListing({
            scope: session,
            entries:
              diagnostics === undefined
                ? []
                : localCopies(diagnostics, session),
          });
        }
      } catch {
        if (sequence === localRequest.current && ownsScope(session)) {
          setLocalReadFailed(session);
        }
      }
    },
    [outbox, ownsScope]
  );
  const refresh = React.useCallback(
    async (session: MuseGenerationOpen, after?: string) => {
      request.current?.abort();
      const controller = new AbortController();
      request.current = controller;
      const signal = AbortSignal.any([session.signal, controller.signal]);
      try {
        const reply = await transport.attention({
          session,
          signal,
          ...(after === undefined ? {} : { after }),
        });
        if (signal.aborted) {
          return;
        }
        if (reply.kind !== "reply") {
          setFailed(session);
          return;
        }
        const { entries, next } = reply.value;
        if (entries.length > 0 && transport.$state.get().kind === "bridge") {
          transport.markKnown(session);
        }
        setFailed(null);
        setListing((previous) => ({
          scope: session,
          next,
          entries:
            after !== undefined && previous?.scope === session
              ? [
                  ...previous.entries,
                  ...entries.filter(
                    (entry) =>
                      !previous.entries.some(
                        ({ runId }) => runId === entry.runId
                      )
                  ),
                ]
              : entries,
        }));
      } catch {
        if (!signal.aborted) {
          setFailed(session);
        }
      }
    },
    [transport]
  );

  React.useEffect(() => {
    if (scope === null) {
      return;
    }
    const off = transport.listen((event) => {
      if (
        (event.type === "open" || event.type === "generation") &&
        event.scope === scope
      ) {
        refresh(scope).catch(() => undefined);
      }
    });
    let releaseOutbox: (() => void) | undefined;
    let observing = true;
    refreshLocal(scope).catch(() => undefined);
    outbox()
      .then((owner) => {
        if (
          observing &&
          owner.personId === scope.personId &&
          !owner.signal.aborted
        ) {
          releaseOutbox = owner.onCommand((world) => {
            if (world === scope.world) {
              refreshLocal(scope).catch(() => undefined);
              refresh(scope).catch(() => undefined);
            }
          });
        }
      })
      .catch(() => undefined);
    return () => {
      observing = false;
      releaseOutbox?.();
      off();
      request.current?.abort();
    };
  }, [scope, state.kind, transport, refresh, refreshLocal, outbox]);

  const inspect = async (
    entry: GenerationAttentionEntry,
    takePosition?: number
  ) => {
    if (scope === null || working === scope) {
      return;
    }
    setWorking(scope);
    setSelected(null);
    setFeedback(null);
    try {
      const media = mediaFor({
        personId: () => scope.personId,
        world: scope.world,
      });
      const value = await readAttentionResult(
        transport,
        media,
        entry,
        scope,
        scope.signal,
        takePosition
      );
      if (!scope.signal.aborted && value !== null) {
        setSelected({ scope, runId: entry.runId, result: value });
      } else if (!scope.signal.aborted) {
        setFeedback({ scope, message: "No retained result is available." });
      }
    } catch {
      if (!scope.signal.aborted) {
        setFeedback({ scope, message: "Could not read the retained result." });
      }
    } finally {
      setWorking((latest) => (latest === scope ? null : latest));
    }
  };

  const act = async (
    entry: GenerationAttentionEntry,
    action: GenerationAction
  ) => {
    if (scope === null || working === scope) {
      return;
    }
    const bridge = isSunoAttention(entry)
      ? transport.sunoRecoverySession?.()
      : null;
    if (bridge && transport.recoverSuno && ownsScope(scope)) {
      setWorking(scope);
      setFeedback(null);
      try {
        await transport.recoverSuno({
          session: scope,
          signal: scope.signal,
          batchId: entry.batchId,
          action: { kind: action, runId: entry.runId },
        });
        if (ownsScope(scope)) {
          setFeedback({ scope, message: "Recovery action recorded." });
          if (action === "dismiss") {
            setSelected(null);
          }
          await refresh(scope);
        }
      } catch {
        if (ownsScope(scope)) {
          setFeedback({
            scope,
            message: "Could not confirm the Suno recovery action.",
          });
        }
      } finally {
        setWorking((latest) => (latest === scope ? null : latest));
      }
      return;
    }
    const canAct = () => {
      const session = transport.session();
      return (
        session !== null &&
        !scope.signal.aborted &&
        !session.signal.aborted &&
        session.personId === scope.personId &&
        session.world === scope.world &&
        session.storeId === scope.storeId
      );
    };
    if (!canAct()) {
      return;
    }
    setWorking(scope);
    setFeedback(null);
    try {
      const batch = await readAttentionBatch(
        transport.read,
        entry,
        scope,
        scope.signal
      );
      if (batch === null || !canAct()) {
        throw new Error("Cannot confirm the original generation.");
      }
      const owner = await outbox();
      if (
        owner.personId !== scope.personId ||
        owner.signal.aborted ||
        scope.signal.aborted
      ) {
        return;
      }
      const pending = (await owner.list(scope.world)).find(
        (row) =>
          row.operation === "action" &&
          row.batchId === entry.batchId &&
          row.action.runId === entry.runId &&
          row.action.action === action
      );
      if (!canAct() || owner.signal.aborted) {
        return;
      }
      if (
        pending === undefined &&
        !batch.runs.some(
          ({ runId, notice, delivery }) =>
            runId === entry.runId &&
            (notice === "open" ||
              (batch.target.kind === "audio" &&
                isSunoAttention(entry) &&
                ((delivery === "delivered" && notice !== "dismissed") ||
                  action === "dismiss")))
        )
      ) {
        throw new Error("The original generation has no open notice.");
      }
      const commandId =
        pending?.operation === "action"
          ? pending.action.commandId
          : crypto.randomUUID();
      const session = {
        personId: scope.personId,
        world: scope.world,
        storeId: scope.storeId,
      };
      const saved = await transport.enqueueAction(
        scope.world,
        { personId: scope.personId, world: scope.world, accepted: batch },
        { commandId, runId: entry.runId, action },
        session
      );
      if (!scope.signal.aborted) {
        const message =
          saved === null
            ? "Recovery action recorded."
            : saved.retryAt === null
              ? "Recovery action is paused."
              : saved.firstAttempt !== null &&
                  saved.firstAttempt.storeId !== scope.storeId
                ? "Recovery action saved. Muse will verify the original generation before sending."
                : "Recovery action queued.";
        setFeedback({ scope, message });
        if (action === "dismiss") {
          setSelected(null);
        }
        await refresh(scope);
      }
    } catch {
      if (!scope.signal.aborted) {
        setFeedback({ scope, message: "Could not queue the recovery action." });
      }
    } finally {
      setWorking((latest) => (latest === scope ? null : latest));
    }
  };

  const discard = async (entry: LocalCopy) => {
    setConfirmingLocal(null);
    if (scope === null || working === scope || !ownsScope(scope)) {
      return;
    }
    setWorking(scope);
    setFeedback(null);
    try {
      const reply = await transport.read({
        batchId: entry.batchId,
        session: scope,
        signal: scope.signal,
      });
      const observed =
        reply.kind === "missing" ||
        (reply.kind === "reply" &&
          reply.value.status === "existing" &&
          reply.value.batchId === entry.batchId);
      if (!(observed && ownsScope(scope))) {
        throw new Error("The original batch could not be checked");
      }
      const discarded = await discardLocal(scope, entry, scope.signal);
      if (ownsScope(scope)) {
        setFeedback({
          scope,
          local: true,
          message: discarded
            ? "Local copy discarded."
            : "The local copy changed. Review it and try again.",
        });
        await refreshLocal(scope);
        if (ownsScope(scope)) {
          attentionStatus.current?.focus();
        }
      }
    } catch {
      if (ownsScope(scope)) {
        setFeedback({
          scope,
          local: true,
          message: "Could not verify and discard the local copy.",
        });
      }
    } finally {
      setWorking((latest) => (latest === scope ? null : latest));
    }
  };

  const count = current?.entries.length ?? 0;
  const total = count + local.length;
  const upgradeRequired =
    state.kind !== "reconnecting" && state.upgradeRequired === true;
  const sunoRecovery = Boolean(transport.sunoRecoverySession?.());
  const menuLabel =
    (state.kind === "bridge" && total === 0) || scope === null
      ? null
      : total === 0
        ? "Generation attention"
        : `Generation attention (${total}${current?.next ? "+" : ""})`;
  const menuContext = React.useMemo(
    () => ({
      upgradeRequired,
      sunoRecovery,
      menu:
        menuLabel === null
          ? null
          : {
              label: menuLabel,
              onSelect: () => {
                const active = document.activeElement;
                returnFocus.current =
                  document.querySelector<HTMLElement>(
                    'button[aria-label="Canvas settings"]'
                  ) ?? (active instanceof HTMLElement ? active : null);
                setOpen(true);
              },
            },
    }),
    [menuLabel, upgradeRequired, sunoRecovery]
  );
  const busy = working !== null && working === scope;

  return (
    <AttentionMenu.Provider value={menuContext}>
      {children}
      <Dialog
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) {
            setSelected(null);
            setConfirmingLocal(null);
          }
        }}
        open={open}
      >
        <DialogContent
          className="max-h-[85dvh] overflow-y-auto"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            returnFocus.current?.focus();
          }}
        >
          <DialogHeader>
            <DialogTitle>Generation attention</DialogTitle>
            <DialogDescription>
              Review saved commands and results that need attention.
            </DialogDescription>
          </DialogHeader>
          <div
            aria-live="polite"
            className="text-sm"
            ref={attentionStatus}
            tabIndex={-1}
          >
            {scope === null
              ? "Reconnecting…"
              : feedback?.scope === scope && feedback.local
                ? message
                : failed === scope
                  ? "Could not load generation attention."
                  : localReadFailed === scope
                    ? "Could not read commands saved on this device."
                    : current === null && local.length === 0
                      ? "Loading…"
                      : total === 0
                        ? "No generations need attention."
                        : message}
          </div>
          {scope !== null && (failed === scope || localReadFailed === scope) ? (
            <Button
              onClick={() => Promise.all([refresh(scope), refreshLocal(scope)])}
              variant="outline"
            >
              Refresh list
            </Button>
          ) : null}
          {local.length > 0 && scope !== null ? (
            <ul className="grid gap-3">
              {local.map((entry) => (
                <li
                  className="grid gap-2 rounded-md border p-3"
                  key={localKey(entry)}
                >
                  <p className="text-sm">{describeLocal(entry)}</p>
                  <p className="break-all text-muted-foreground text-xs">
                    Batch {entry.batchId}
                  </p>
                  <div>
                    <Button
                      disabled={busy}
                      onClick={(event) => {
                        returnLocalFocus.current = event.currentTarget;
                        setConfirmingLocal({ scope, entry });
                      }}
                      size="sm"
                      variant="outline"
                    >
                      Discard local copy
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          ) : null}
          {count > 0 ? (
            <ul className="grid gap-3">
              {current?.entries.map((entry) => {
                const { canCheckAgain, canRetryResult } =
                  generationRecoveryActions(entry);
                const suno = isSunoAttention(entry);
                const canAct =
                  state.kind === "server" || (suno && sunoRecovery);
                return (
                  <li
                    className="grid gap-2 rounded-md border p-3"
                    key={entry.runId}
                  >
                    <p className="text-sm">{describe(entry)}</p>
                    {!suno && (entry.recoveryDiagnostic ?? entry.diagnostic) ? (
                      <p className="break-words text-muted-foreground text-xs">
                        {entry.recoveryDiagnostic ?? entry.diagnostic}
                      </p>
                    ) : null}
                    <div className="flex flex-wrap gap-2">
                      {entry.execution !== "failed" &&
                      !entry.audioTakes &&
                      entry.diagnostic !== "suno_submission_unknown" ? (
                        <Button
                          disabled={busy}
                          onClick={() => inspect(entry)}
                          size="sm"
                          variant="outline"
                        >
                          Inspect result
                        </Button>
                      ) : null}
                      {canCheckAgain ? (
                        <Button
                          disabled={busy || !canAct}
                          onClick={() => act(entry, "check")}
                          size="sm"
                          variant="outline"
                        >
                          Check again
                        </Button>
                      ) : null}
                      {canRetryResult ? (
                        <Button
                          disabled={busy || !canAct}
                          onClick={() => act(entry, "retry-result")}
                          size="sm"
                          variant="outline"
                        >
                          Retry result
                        </Button>
                      ) : null}
                      <Button
                        disabled={busy || !canAct}
                        onClick={() => act(entry, "dismiss")}
                        size="sm"
                        variant="outline"
                      >
                        Dismiss
                      </Button>
                    </div>
                    {entry.audioTakes ? (
                      <ul className="grid gap-1.5">
                        {entry.audioTakes.slots.map((slot) => (
                          <li
                            className="flex flex-wrap items-center gap-2 text-sm"
                            key={slot.position}
                          >
                            <span>{`Take ${slot.position}`}</span>
                            {slot.status === "ready" ? (
                              <>
                                <span className="text-muted-foreground text-xs">
                                  {formatDuration(slot.media.durationMs)}
                                </span>
                                <Button
                                  disabled={busy}
                                  onClick={() => inspect(entry, slot.position)}
                                  size="sm"
                                  variant="outline"
                                >
                                  {`Inspect Take ${slot.position}`}
                                </Button>
                              </>
                            ) : (
                              <span className="text-muted-foreground text-xs">
                                {missingTakeReason(slot.diagnostic)}
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    {result?.runId === entry.runId ? (
                      <div className="grid gap-2">
                        <RetainedPreview result={result.result} />
                        <Button
                          onClick={() =>
                            download(result.result.blob, result.result.name)
                          }
                          size="sm"
                          variant="outline"
                        >
                          {result.result.takePosition === undefined
                            ? "Download result"
                            : `Download Take ${result.result.takePosition}`}
                        </Button>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          ) : null}
          {scope !== null && current?.next ? (
            <Button
              onClick={() => refresh(scope, current.next ?? undefined)}
              variant="outline"
            >
              Load more
            </Button>
          ) : null}
          <Dialog
            onOpenChange={(next) => {
              if (!next) {
                setConfirmingLocal(null);
              }
            }}
            open={confirming !== null}
          >
            {confirming === null ? null : (
              <DialogContent
                onCloseAutoFocus={(event) => {
                  event.preventDefault();
                  if (!returnLocalFocus.current?.isConnected) {
                    attentionStatus.current?.focus();
                    return;
                  }
                  returnLocalFocus.current.focus();
                }}
              >
                <DialogHeader>
                  <DialogTitle>Discard the local copy?</DialogTitle>
                  <DialogDescription>
                    Muse will check the original batch, then remove this copy
                    from this device. A run the server already accepted can
                    still finish.
                  </DialogDescription>
                </DialogHeader>
                <DialogFooter>
                  <Button
                    onClick={() => setConfirmingLocal(null)}
                    variant="outline"
                  >
                    Keep copy
                  </Button>
                  <Button
                    onClick={() => discard(confirming)}
                    variant="destructive"
                  >
                    Discard copy
                  </Button>
                </DialogFooter>
              </DialogContent>
            )}
          </Dialog>
        </DialogContent>
      </Dialog>
    </AttentionMenu.Provider>
  );
}
