import { isSunoAudioModelRef } from "@splayflo/models/contracts/models/kie/sunoAudio";
import { readNodeIncarnation } from "@splayflo/sync";
import * as Y from "@splayflo/sync/document";
import { llmMockEnabled } from "@splayflo/uikit";
import {
  type GenerationAccepted,
  type GenerationAction,
  type GenerationKind,
  MAX_REQUEST_BODY_BYTES,
} from "@splayflo/wire";
import * as React from "react";
import type { MediaRef } from "@/assets/types";
import { DATA_KEY, NODES_MAP } from "@/canvasDoc/canvasDocLayout";
import { useCanvasDoc } from "@/canvasDoc/useCanvasDoc";
import {
  CANVAS_UPDATING,
  type FinishCanvasActivity,
} from "@/editor/createLeavePreparation";
import { useFlowLeavePreparation } from "@/editor/FlowPersistenceContext";
import { completionForLlmHistoryVersion } from "@/llmHistory/completionForLlmHistoryVersion";
import type { FlowLlmHistoryVersion } from "@/llmHistory/types";
import {
  MEDIA_RUN_BLOCKING_ISSUES,
  MOCK_MODE_CHANGED,
} from "@/nodes/llm/constants";
import type { VideoObserverNotice } from "@/nodes/llm/useMediaJobBatch/useMediaJobBatch";
import { useOptionalCanvasLease } from "@/storage/CanvasLeaseContext";
import { useFlowStorage } from "@/storage/FlowStorageContext";
import type {
  GenerationCommand,
  GenerationCommandSession,
  GenerationObservation,
} from "@/storage/synced/types";
import {
  clearLlmBatchProgress,
  publishLlmBatchProgress,
} from "@/stores/flowLlmBatchProgress";
import { publishLlmCompletion } from "@/stores/flowLlmCompletions";
import {
  $flowLlmHistories,
  flowLlmHistoryFor,
} from "@/stores/flowLlmHistories";
import {
  $flowLlmRunStreams,
  clearLlmRunBatch,
  setLlmRunSnapshot,
  startLlmRunBatch,
} from "@/stores/flowLlmRunStreams";
import { ABORTED_ERROR, type NodeRunOutcome } from "@/stores/flowNodeRunners";
import { isRecord } from "@/utils/isRecord";
import {
  createGenerationController,
  type GenerationRunOutcome,
} from "./createGenerationController";
import {
  createGenerationIntent,
  type GenerationRunInput,
} from "./createGenerationIntent";
import { describeGenerationStatus } from "./generationStatusLabel";
import { readGenerationProjection } from "./readGenerationProjection";
import {
  type GenerationNodeState,
  type GenerationNodeTransport,
  sameGenerationTarget,
} from "./types";
import { watchGenerationText } from "./watchGenerationText";

type RunMode = "legacy" | "server" | "blocked";
export type RunTicket = {
  mode: RunMode;
  signal: AbortSignal;
  readiness: AbortSignal | undefined;
  authority: GenerationCommandSession | undefined;
  incarnation: ReturnType<typeof readNodeIncarnation>;
};
type Params = {
  nodeId: string;
  kind: GenerationKind;
  transport?: GenerationNodeTransport;
  notify: (message: string) => void;
  projectMedia?: (media: MediaRef, version?: FlowLlmHistoryVersion) => void;
};
type Starting = {
  batchId: string;
  sunoAudio: boolean;
  controller: AbortController;
  saved: Promise<unknown>;
  scope: GenerationCommandSession;
};

const DISCONNECTED = { kind: "reconnecting" } satisfies GenerationNodeState;
const ABORTED = { ok: false, error: ABORTED_ERROR } satisfies NodeRunOutcome;
const SERVER_UNAVAILABLE = "Server generation is unavailable on this canvas.";

async function whileObserving<T>(
  work: Promise<T>,
  signal: AbortSignal
): Promise<T> {
  signal.throwIfAborted();
  let discard = () => undefined;
  const abort = new Promise<never>((_, reject) => {
    const stop = () => reject(new Error(ABORTED_ERROR));
    signal.addEventListener("abort", stop, { once: true });
    discard = () => {
      signal.removeEventListener("abort", stop);
      return undefined;
    };
  });
  try {
    return await Promise.race([work, abort]);
  } finally {
    discard();
  }
}

function sameScope(
  a: GenerationCommandSession,
  b: GenerationCommandSession
): boolean {
  return (
    a.world === b.world && a.personId === b.personId && a.storeId === b.storeId
  );
}

export function useServerGeneration({
  nodeId,
  kind,
  transport: configured,
  notify,
  projectMedia,
}: Params) {
  const storage = useFlowStorage();
  const preparation = useFlowLeavePreparation();
  const transport = storage.sync === null ? undefined : configured;
  const lease = useOptionalCanvasLease();
  const canvasDoc = useCanvasDoc();
  const canvasId = lease?.canvasId;
  const lifetime = React.useRef(new AbortController());
  React.useLayoutEffect(() => {
    if (lifetime.current.signal.aborted) {
      lifetime.current = new AbortController();
    }
    const controller = lifetime.current;
    return () => controller.abort();
  }, []);
  const watchProjection = React.useCallback(
    (watch: () => void) => {
      if (!transport) {
        return () => undefined;
      }
      let doc = canvasDoc.$doc.get();
      const changed = (transaction: Y.Transaction) => {
        const nodes: unknown = transaction.doc.getMap(NODES_MAP);
        if (
          [...transaction.changed].some(
            ([type, keys]) =>
              type === nodes || keys.has("generation") || keys.has(DATA_KEY)
          )
        ) {
          watch();
        }
      };
      doc?.on("afterTransaction", changed);
      const off = canvasDoc.$doc.listen((next) => {
        doc?.off("afterTransaction", changed);
        doc = next;
        doc?.on("afterTransaction", changed);
        watch();
      });
      return () => {
        doc?.off("afterTransaction", changed);
        off();
      };
    },
    [canvasDoc, transport]
  );
  const rawProjection = React.useCallback((): unknown => {
    const node = canvasDoc.$doc.get()?.getMap(NODES_MAP).get(nodeId);
    const data = node instanceof Y.Map ? node.get(DATA_KEY) : undefined;
    return data instanceof Y.Map
      ? data.get("generation")
      : isRecord(data)
        ? data.generation
        : undefined;
  }, [canvasDoc, nodeId]);
  const raw = React.useSyncExternalStore(watchProjection, rawProjection);
  const projection = React.useMemo(() => readGenerationProjection(raw), [raw]);
  const stateOf = React.useCallback(
    (): GenerationNodeState => transport?.$state.get() ?? DISCONNECTED,
    [transport]
  );
  const watchState = React.useCallback(
    (watch: () => void) => transport?.$state.listen(watch) ?? (() => undefined),
    [transport]
  );
  const state = React.useSyncExternalStore(watchState, stateOf);
  const lastWritableScope = React.useRef<GenerationCommandSession | null>(null);
  React.useLayoutEffect(() => {
    if (state.kind !== "reconnecting") {
      lastWritableScope.current = state.kind === "server" ? state.scope : null;
    }
  }, [state]);
  const knownAddress = React.useRef<Pick<
    GenerationCommandSession,
    "personId" | "world"
  > | null>(null);
  const hasProjection = React.useCallback(() => {
    const doc = canvasDoc.$doc.get();
    if (!transport || doc === null) {
      return false;
    }
    for (const node of doc.getMap(NODES_MAP).values()) {
      const data = node instanceof Y.Map ? node.get(DATA_KEY) : undefined;
      if (
        data instanceof Y.Map
          ? data.has("generation")
          : isRecord(data) && Object.hasOwn(data, "generation")
      ) {
        return true;
      }
    }
    return false;
  }, [canvasDoc, transport]);
  const projectionPresent = React.useSyncExternalStore(
    watchProjection,
    hasProjection
  );
  const addressIsKnown = React.useCallback(
    (scope: GenerationCommandSession) =>
      knownAddress.current?.personId === scope.personId &&
      knownAddress.current.world === scope.world,
    []
  );
  const modeNow = React.useCallback((): RunMode => {
    if (!transport) {
      return "legacy";
    }
    const state = stateOf();
    if (
      state.kind === "reconnecting" ||
      state.scope.signal.aborted ||
      canvasDoc.$doc.get() === null
    ) {
      return "blocked";
    }
    const p = readGenerationProjection(rawProjection());
    if (
      state.kind === "bridge" &&
      !addressIsKnown(state.scope) &&
      !hasProjection()
    ) {
      return "legacy";
    }
    return state.kind === "server" && p.kind !== "unrecognized"
      ? "server"
      : "blocked";
  }, [
    transport,
    stateOf,
    canvasDoc,
    hasProjection,
    rawProjection,
    addressIsKnown,
  ]);
  const watchMode = React.useCallback(
    (watch: () => void) => {
      const offState = watchState(watch);
      const offProjection = watchProjection(watch);
      return () => {
        offState();
        offProjection();
      };
    },
    [watchState, watchProjection]
  );
  const mode = React.useSyncExternalStore(watchMode, modeNow);
  const bridgeAuthority = React.useCallback(() => {
    if (canvasDoc.$doc.get() === null || hasProjection()) {
      return undefined;
    }
    const ready = stateOf();
    const scope =
      ready.kind === "reconnecting"
        ? ready.bridge
        : ready.kind === "bridge" && !ready.scope.signal.aborted
          ? ready.scope
          : undefined;
    return scope !== undefined && !addressIsKnown(scope) ? scope : undefined;
  }, [canvasDoc, hasProjection, stateOf, addressIsKnown]);
  const legacyAllowed = React.useCallback(
    () => !transport || bridgeAuthority() !== undefined,
    [transport, bridgeAuthority]
  );
  const legacyContinuing = React.useSyncExternalStore(watchMode, legacyAllowed);
  React.useEffect(() => {
    const scope = state.kind === "reconnecting" ? state.bridge : state.scope;
    if (scope !== undefined && projectionPresent) {
      knownAddress.current = scope;
      transport?.markKnown(scope);
    }
  }, [state, projectionPresent, transport]);

  const target = React.useCallback(() => {
    const incarnation = readNodeIncarnation(
      canvasDoc.$doc.get()?.getMap(NODES_MAP).get(nodeId)
    );
    return canvasId !== undefined && incarnation !== null
      ? { canvasId, nodeId, incarnation, kind }
      : null;
  }, [canvasDoc, canvasId, nodeId, kind]);
  const known = projection.kind === "known" ? projection : null;
  const bound = target();
  const active =
    known?.active &&
    bound !== null &&
    sameGenerationTarget(known.active.target, bound)
      ? known.active
      : null;
  const [recoveredModelError, setRecoveredModelError] = React.useState<
    string | null
  >(null);
  const [pending, setPending] = React.useState<readonly GenerationCommand[]>(
    []
  );
  React.useEffect(() => {
    if (transport === undefined || state.kind === "reconnecting") {
      return;
    }
    const { scope } = state;
    let current = true;
    let off: () => void = () => undefined;
    let revision = 0;
    const recovery = new AbortController();
    let observedBatch: string | undefined;
    transport.outbox().then(
      (outbox) => {
        if (
          !current ||
          outbox.personId !== scope.personId ||
          outbox.signal.aborted
        ) {
          return;
        }
        const read = () => {
          const request = ++revision;
          outbox.list(scope.world).then(
            (rows) => {
              if (
                current &&
                request === revision &&
                !outbox.signal.aborted &&
                !scope.signal.aborted
              ) {
                const binding = target();
                const forTarget = rows.filter(
                  ({ intent }) =>
                    binding !== null &&
                    sameGenerationTarget(
                      binding,
                      "target" in intent ? intent.target : intent
                    )
                );
                setPending(forTarget);
                const resumed =
                  kind === "model" && state.kind === "server"
                    ? forTarget.find(
                        (row) =>
                          row.operation === "submit" &&
                          row.batchId !== starting.current?.batchId
                      )
                    : undefined;
                if (
                  resumed?.operation === "submit" &&
                  resumed.batchId !== observedBatch
                ) {
                  observedBatch = resumed.batchId;
                  const signal = AbortSignal.any([
                    recovery.signal,
                    outbox.signal,
                    scope.signal,
                  ]);
                  createGenerationController({
                    transport,
                    target,
                    projection: () => readGenerationProjection(rawProjection()),
                    history: () =>
                      flowLlmHistoryFor(resumed.intent.canvasId, nodeId),
                    watchProjection,
                    watchHistory: $flowLlmHistories.listen,
                  })
                    .observe({ intent: resumed.intent, outbox, scope, signal })
                    .then(
                      (result) => {
                        if (
                          !(
                            signal.aborted ||
                            result.ok ||
                            result.fromFinalizedBatch
                          ) &&
                          result.error !== ABORTED_ERROR
                        ) {
                          setRecoveredModelError(result.error);
                        }
                      },
                      () => undefined
                    );
                }
              }
            },
            () => undefined
          );
        };
        off = outbox.onCommand((world) => {
          if (world === scope.world) {
            read();
          }
        });
        read();
      },
      () => undefined
    );
    return () => {
      current = false;
      recovery.abort();
      off();
    };
  }, [target, state, transport, kind, nodeId, rawProjection, watchProjection]);

  const activeBatchId = active?.batchId;
  const activeRef = React.useRef(active);
  activeRef.current = active;
  const personId =
    state.kind === "reconnecting" ? undefined : state.scope.personId;
  const world = state.kind === "reconnecting" ? undefined : state.scope.world;
  React.useEffect(() => {
    const batch = activeRef.current;
    if (
      !transport ||
      kind !== "text" ||
      batch === null ||
      !("acceptedStoreId" in batch) ||
      batch.batchId !== activeBatchId ||
      personId === undefined ||
      world === undefined
    ) {
      return;
    }
    startLlmRunBatch(nodeId, batch.batchId, batch.runs);
    const unsubscribe = watchGenerationText(
      transport,
      { personId, world },
      batch,
      (snapshot) => setLlmRunSnapshot(nodeId, snapshot)
    );
    return () => {
      unsubscribe();
      if ($flowLlmRunStreams.get()[nodeId]?.batchId === batch.batchId) {
        clearLlmBatchProgress(nodeId);
        clearLlmRunBatch(nodeId);
      }
    };
  }, [transport, nodeId, kind, activeBatchId, personId, world]);
  React.useEffect(() => {
    if (
      kind === "text" &&
      active !== null &&
      personId !== undefined &&
      world !== undefined
    ) {
      const { delivered, failed, empty, canceled, attention } = active.counts;
      publishLlmBatchProgress(nodeId, {
        completed: delivered,
        failed: failed + empty + canceled,
        unresolved: attention,
        total: active.runs.length,
      });
    }
  }, [active, kind, nodeId, personId, world]);

  const [startingId, setStartingId] = React.useState<string | null>(null);
  const [acceptedLocally, setAcceptedLocally] =
    React.useState<GenerationAccepted | null>(null);
  const starting = React.useRef<Starting | null>(null);
  const [stopError, setStopError] = React.useState<string | null>(null);
  const [refreshed, setRefreshed] =
    React.useState<GenerationObservation | null>(null);
  React.useEffect(() => {
    if (
      !transport ||
      activeBatchId === undefined ||
      startingId === activeBatchId ||
      personId === undefined ||
      world === undefined
    ) {
      return;
    }
    const lifetime = new AbortController();
    const off = transport.listen((event) => {
      if (
        lifetime.signal.aborted ||
        event.scope.signal.aborted ||
        event.scope.personId !== personId ||
        event.scope.world !== world ||
        (event.type !== "open" &&
          (event.type !== "generation" ||
            event.value.batchId !== activeBatchId))
      ) {
        return;
      }
      const signal = AbortSignal.any([lifetime.signal, event.scope.signal]);
      transport
        .read({ session: event.scope, batchId: activeBatchId, signal })
        .then(
          (reply) => {
            const batch = reply.kind === "reply" ? reply.value : null;
            const binding = target();
            if (
              !signal.aborted &&
              batch?.status === "existing" &&
              (batch.outcome === "accepted" || batch.outcome === "recovery") &&
              batch.batchId === activeBatchId &&
              binding !== null &&
              sameGenerationTarget(batch.target, binding) &&
              batch.progress.phase !== "finalized"
            ) {
              setRefreshed((old) =>
                old?.batchId === batch.batchId && old.revision >= batch.revision
                  ? old
                  : batch
              );
            }
          },
          () => undefined
        );
    });
    return () => {
      lifetime.abort();
      off();
    };
  }, [transport, activeBatchId, personId, world, startingId, target]);
  const capture = React.useCallback((): RunTicket => {
    const ready = stateOf();
    return {
      mode: modeNow(),
      signal: lifetime.current.signal,
      readiness: ready.kind === "reconnecting" ? undefined : ready.scope.signal,
      authority: ready.kind === "reconnecting" ? undefined : ready.scope,
      incarnation: target()?.incarnation ?? null,
    };
  }, [modeNow, stateOf, target]);
  const sameIncarnation = React.useCallback(
    (ticket: RunTicket) => {
      const current = target()?.incarnation;
      return (
        !ticket.signal.aborted &&
        (ticket.incarnation === null ||
          (current?.client === ticket.incarnation.client &&
            current.clock === ticket.incarnation.clock))
      );
    },
    [target]
  );
  const sameMode = React.useCallback(
    (ticket: RunTicket) =>
      !ticket.readiness?.aborted &&
      ticket.mode === modeNow() &&
      sameIncarnation(ticket),
    [modeNow, sameIncarnation]
  );
  const bridgeCurrent = React.useCallback(
    (ticket: RunTicket) => {
      if (!sameIncarnation(ticket)) {
        return false;
      }
      if (transport === undefined) {
        return true;
      }
      const bridge = bridgeAuthority();
      return (
        ticket.authority !== undefined &&
        bridge !== undefined &&
        sameScope(ticket.authority, bridge)
      );
    },
    [transport, bridgeAuthority, sameIncarnation]
  );
  const run = async (
    input: GenerationRunInput,
    ticket: RunTicket,
    admitted?: FinishCanvasActivity
  ): Promise<GenerationRunOutcome> => {
    if (!sameMode(ticket)) {
      return ABORTED;
    }
    const scope = transport?.session();
    const binding = target();
    if (
      !(transport && scope && binding) ||
      ticket.mode !== "server" ||
      lease?.status.get() !== "owner"
    ) {
      return { ok: false, error: SERVER_UNAVAILABLE };
    }
    const live = readGenerationProjection(rawProjection());
    if (
      starting.current !== null ||
      (live.kind === "known" && live.active !== null)
    ) {
      return { ok: false, error: "A generation batch is already open." };
    }
    const controller = new AbortController();
    const signal = AbortSignal.any([ticket.signal, controller.signal]);
    const intent = createGenerationIntent(binding, input);
    if (kind === "model") {
      setRecoveredModelError(null);
    }
    if (
      input.children !== undefined &&
      new TextEncoder().encode(
        JSON.stringify({ ...intent, firstAttemptStoreId: scope.storeId })
      ).byteLength > MAX_REQUEST_BODY_BYTES
    ) {
      return {
        ok: false,
        error:
          "The combined sequence request is too large. Run fewer prompts at once.",
      };
    }
    const finish =
      admitted ?? preparation?.begin("saving the generation command");
    if (finish === null) {
      return { ok: false, error: CANVAS_UPDATING };
    }
    const mock = llmMockEnabled();
    const prepared = transport.outbox().then(async (outbox) => {
      const commands = await outbox.list(scope.world);
      const current = transport.session();
      const latest = target();
      if (
        signal.aborted ||
        !current ||
        !sameScope(scope, current) ||
        current.signal.aborted ||
        lease.status.get() !== "owner" ||
        outbox.personId !== scope.personId ||
        outbox.signal.aborted ||
        latest === null ||
        !sameGenerationTarget(latest, binding) ||
        modeNow() !== "server"
      ) {
        throw new Error(ABORTED_ERROR);
      }
      if (
        commands.some(
          ({ intent, operation }) =>
            operation !== "action" &&
            sameGenerationTarget(
              binding,
              "target" in intent ? intent.target : intent
            )
        )
      ) {
        throw new Error("A generation command is already pending.");
      }
      // Only a new command is subject to this gate. A saved command owns its mode.
      if (mock !== llmMockEnabled()) {
        throw new Error(MOCK_MODE_CHANGED);
      }
      await outbox.enqueueSubmit(
        scope.world,
        intent,
        input.input.model3dCreationRevision
      );
      return outbox;
    });
    prepared.then(
      () => finish?.(),
      (error: unknown) =>
        finish?.(
          error instanceof Error
            ? error
            : new Error("Could not save the generation command.")
        )
    );
    starting.current = {
      batchId: intent.batchId,
      sunoAudio: intent.children.some(({ submission }) =>
        isSunoAudioModelRef(submission.modelRef)
      ),
      controller,
      saved: prepared,
      scope,
    };
    setStartingId(intent.batchId);
    setStopError(null);
    try {
      const outbox = await whileObserving(prepared, signal);
      const observer = createGenerationController({
        target,
        transport,
        projection: () => readGenerationProjection(rawProjection()),
        history: () => flowLlmHistoryFor(binding.canvasId, nodeId),
        onAccepted: setAcceptedLocally,
        watchProjection,
        watchHistory: $flowLlmHistories.listen,
      });
      const observationSignal = AbortSignal.any([signal, outbox.signal]);
      const outcome = await observer.observe({
        intent,
        outbox,
        scope,
        signal: observationSignal,
      });
      if (observationSignal.aborted) {
        return ABORTED;
      }
      if (outcome.ok) {
        const version = outcome.selected;
        if (version.media !== undefined) {
          projectMedia?.(version.media, version);
        } else {
          publishLlmCompletion(completionForLlmHistoryVersion(nodeId, version));
        }
        if (outcome.warning !== undefined) {
          notify(outcome.warning);
        }
        return observationSignal.aborted ? ABORTED : { ok: true };
      }
      return outcome;
    } catch (cause) {
      return signal.aborted
        ? ABORTED
        : {
            ok: false,
            error:
              cause instanceof Error
                ? cause.message
                : "Could not save generation.",
          };
    } finally {
      if (starting.current?.batchId === intent.batchId) {
        starting.current = null;
        if (!ticket.signal.aborted) {
          setStartingId(null);
        }
      }
    }
  };
  const observation = (
    accepted: GenerationObservation,
    scope: GenerationCommandSession
  ) => ({
    accepted,
    personId: scope.personId,
    world: scope.world,
  });
  const stop = async () => {
    const local = starting.current;
    local?.controller.abort();
    const state = stateOf();
    const scope =
      transport?.session() ??
      (state.kind === "reconnecting" ? lastWritableScope.current : null);
    if (!transport) {
      return;
    }
    const live = readGenerationProjection(rawProjection());
    const binding = target();
    const accepted =
      live.kind === "known" &&
      live.active !== null &&
      binding !== null &&
      sameGenerationTarget(live.active.target, binding)
        ? live.active
        : null;
    const sunoRecovery = transport.sunoRecoverySession?.();
    if (
      !scope &&
      sunoRecovery &&
      accepted &&
      live.kind === "known" &&
      live.sunoActiveBatchId === accepted.batchId
    ) {
      try {
        await transport.recoverSuno?.({
          session: sunoRecovery,
          target: accepted.target,
          batchId: accepted.batchId,
          signal: lifetime.current.signal,
          action: { kind: "stop" },
        });
      } catch {
        if (!lifetime.current.signal.aborted) {
          setStopError("Could not confirm Stop.");
        }
      }
      return;
    }
    if (!scope || state.kind === "bridge" || state.kind === "recovery") {
      return;
    }
    const queued = pending.find(
      (row) =>
        row.operation === "submit" &&
        row.world === scope.world &&
        row.personId === scope.personId &&
        binding !== null &&
        sameGenerationTarget(row.intent, binding)
    );
    const batchId = local?.batchId ?? accepted?.batchId ?? queued?.batchId;
    if (
      batchId === undefined ||
      (local && !sameScope(local.scope, scope)) ||
      (accepted === null && queued?.missingFromStore === scope.storeId)
    ) {
      return;
    }
    try {
      await local?.saved;
      const outbox = await transport.outbox();
      if (outbox.personId !== scope.personId || outbox.signal.aborted) {
        return;
      }
      await transport.enqueueStop(
        scope.world,
        batchId,
        accepted?.batchId === batchId ? observation(accepted, scope) : undefined
      );
    } catch (cause) {
      if (
        !(
          lifetime.current.signal.aborted ||
          (cause instanceof Error && cause.message === ABORTED_ERROR)
        )
      ) {
        setStopError(
          cause instanceof Error ? cause.message : "Could not save Stop."
        );
      }
    }
  };
  const action = async (runId: string, command: GenerationAction) => {
    const scope = transport?.session();
    const notice = known?.attention.get(runId);
    const batchId = notice?.batchId;
    if (!transport || batchId === undefined || !notice) {
      return;
    }
    if (
      (command === "check" && !notice.canCheckAgain) ||
      (command === "retry-result" && !notice.canRetryResult)
    ) {
      return;
    }
    const sunoRecovery = notice.sunoAudio && transport.sunoRecoverySession?.();
    const binding = target();
    if (!scope && sunoRecovery && binding !== null) {
      try {
        await transport.recoverSuno?.({
          session: sunoRecovery,
          target: binding,
          batchId,
          signal: lifetime.current.signal,
          action: { kind: command, runId },
        });
      } catch {
        if (!lifetime.current.signal.aborted) {
          setStopError("Could not confirm the Suno recovery action.");
        }
      }
      return;
    }
    if (!scope || modeNow() !== "server") {
      return;
    }
    try {
      const reply = await transport.read({
        session: scope,
        batchId,
        signal: lifetime.current.signal,
      });
      const batch = reply.kind === "reply" ? reply.value : null;
      const outbox = await transport.outbox();
      const existing = (await outbox.list(scope.world)).find(
        (row) =>
          row.operation === "action" &&
          row.batchId === batchId &&
          row.action.runId === runId &&
          row.action.action === command
      );
      const currentTarget = target();
      const currentScope = transport.session();
      if (
        scope.signal.aborted ||
        lifetime.current.signal.aborted ||
        currentScope === null ||
        currentScope.signal.aborted ||
        outbox.personId !== scope.personId ||
        outbox.signal.aborted ||
        !sameScope(scope, currentScope) ||
        currentTarget === null ||
        batch?.status !== "existing" ||
        (batch.outcome !== "accepted" && batch.outcome !== "recovery") ||
        batch.batchId !== batchId ||
        !sameGenerationTarget(batch.target, currentTarget) ||
        !batch.runs.some(
          (run) =>
            run.runId === runId &&
            (run.notice === "open" ||
              (notice.sunoAudio &&
                reply.kind === "reply" &&
                reply.sunoAudio &&
                run.delivery === "delivered" &&
                run.notice !== "dismissed") ||
              existing?.operation === "action")
        )
      ) {
        return;
      }
      await transport.enqueueAction(
        scope.world,
        { personId: scope.personId, world: scope.world, accepted: batch },
        {
          commandId:
            existing?.operation === "action"
              ? existing.action.commandId
              : crypto.randomUUID(),
          runId,
          action: command,
        },
        { personId: scope.personId, world: scope.world, storeId: scope.storeId }
      );
    } catch (cause) {
      if (!lifetime.current.signal.aborted) {
        setStopError(
          cause instanceof Error
            ? cause.message
            : "Could not save generation action."
        );
      }
    }
  };
  const hasActiveBatch =
    active != null ||
    startingId !== null ||
    pending.some(({ operation }) => operation !== "action");
  const canRecoverSuno = Boolean(transport?.sunoRecoverySession?.());
  const observers: VideoObserverNotice[] = [...(known?.attention ?? [])].map(
    ([
      runId,
      { issue, diagnostic, sunoAudio, canCheckAgain, canRetryResult },
    ]) => {
      const writable =
        mode === "server" || (sunoAudio === true && canRecoverSuno);
      return {
        jobId: runId,
        issue,
        ...((sunoAudio || kind === "model") && diagnostic
          ? { diagnostic }
          : {}),
        canDismiss: writable,
        canCheckAgain: writable && canCheckAgain,
        canRetryResult: writable && canRetryResult,
      };
    }
  );
  const local =
    startingId !== null &&
    acceptedLocally?.batchId === startingId &&
    bound !== null &&
    sameGenerationTarget(acceptedLocally.target, bound)
      ? acceptedLocally
      : null;
  const observed =
    active &&
    refreshed?.batchId === active.batchId &&
    refreshed.revision > active.revision
      ? refreshed
      : active;
  const latest =
    known?.finalized &&
    bound !== null &&
    sameGenerationTarget(known.finalized.target, bound)
      ? known.finalized
      : null;
  const current =
    observed ?? (local?.progress.phase !== "finalized" ? local : null);
  const activeSuno =
    current !== null && known?.sunoActiveBatchId === current.batchId;
  const pendingSuno =
    (startingId !== null && starting.current?.sunoAudio === true) ||
    pending.some(
      ({ intent }) =>
        "children" in intent &&
        intent.children.some(({ submission }) =>
          isSunoAudioModelRef(submission.modelRef)
        )
    );
  const unconfirmedSubmits = pending.filter(
    ({ batchId, operation, intent, missingFromStore }) =>
      (operation === "submit" ||
        (operation === "stop" &&
          "children" in intent &&
          missingFromStore !== undefined)) &&
      batchId !== current?.batchId &&
      batchId !== latest?.batchId &&
      batchId !== local?.batchId
  );
  const uncertainSubmits = unconfirmedSubmits.filter(
    ({ firstAttempt, lastDiagnostic, retryAt }) =>
      firstAttempt !== null &&
      lastDiagnostic === "store_reset" &&
      retryAt === null
  );
  const acknowledgeable =
    state.kind === "server" &&
    mode === "server" &&
    current === null &&
    lease?.status.get() === "owner"
      ? uncertainSubmits.find(
          (row) =>
            row.personId === state.scope.personId &&
            row.world === state.scope.world &&
            row.missingFromStore === state.scope.storeId
        )
      : undefined;
  const acknowledgeUncertain = async () => {
    const scope = transport?.session();
    const binding = target();
    const live = readGenerationProjection(rawProjection());
    if (
      !(transport && scope && binding && acknowledgeable) ||
      scope.signal.aborted ||
      lifetime.current.signal.aborted ||
      scope.personId !== acknowledgeable.personId ||
      scope.world !== acknowledgeable.world ||
      scope.storeId !== acknowledgeable.missingFromStore ||
      !("children" in acknowledgeable.intent) ||
      !sameGenerationTarget(acknowledgeable.intent, binding) ||
      lease?.status.get() !== "owner" ||
      (live.kind === "known" &&
        (live.active !== null ||
          live.finalized?.batchId === acknowledgeable.batchId))
    ) {
      return;
    }
    try {
      const outbox = await transport.outbox();
      if (
        scope.signal.aborted ||
        lifetime.current.signal.aborted ||
        outbox.signal.aborted
      ) {
        return;
      }
      const archived = await outbox.acknowledgeUncertainSubmit?.(
        {
          personId: scope.personId,
          world: scope.world,
          storeId: scope.storeId,
        },
        acknowledgeable
      );
      if (archived) {
        if (starting.current?.batchId === acknowledgeable.batchId) {
          starting.current.controller.abort();
        }
        setStopError(null);
      }
    } catch {
      if (!lifetime.current.signal.aborted) {
        setStopError("Could not acknowledge the uncertain generation.");
      }
    }
  };
  const status = describeGenerationStatus({
    active: current,
    finalized: local?.progress.phase === "finalized" ? local : latest,
    unsent:
      (startingId !== null &&
        local === null &&
        latest?.batchId !== startingId &&
        !uncertainSubmits.some(({ batchId }) => batchId === startingId)) ||
      unconfirmedSubmits.length > uncertainSubmits.length,
    uncertain: uncertainSubmits.length > 0,
    reconnecting: state.kind === "reconnecting",
    attention: observers.length > 0 || (local?.counts.attention ?? 0) > 0,
  });
  return {
    mode,
    modeNow,
    watchMode,
    capture,
    sameMode,
    bridgeCurrent,
    legacyAllowed,
    legacyContinuing,
    run,
    stop,
    canStopSuno: canRecoverSuno && activeSuno,
    sunoInFlight: activeSuno || pendingSuno,
    stopError,
    recoveredModelError,
    action,
    observers,
    hasActiveBatch,
    active: current,
    status,
    statusLabel: status?.label ?? null,
    acknowledgeUncertain:
      acknowledgeable === undefined ? undefined : acknowledgeUncertain,
    blocksDeletion:
      hasActiveBatch ||
      (known?.attention.size ?? 0) > 0 ||
      projection.kind === "unrecognized",
    blocksNewRun:
      mode === "blocked" ||
      (kind !== "image" &&
        kind !== "text" &&
        observers.some(({ issue }) => MEDIA_RUN_BLOCKING_ISSUES.has(issue))),
  };
}
