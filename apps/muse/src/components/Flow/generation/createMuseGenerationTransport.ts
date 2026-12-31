import type {
  GenerationCommandSession,
  GenerationNodeTransport,
  GenerationOutbox,
  StorageTimers,
  SyncedFlowStorage,
} from "@splayflo/flow";
import { sameGenerationTarget } from "@splayflo/flow";
import {
  GENERATION_BRIDGE_PROTOCOL,
  GENERATION_OUTBOX_CAPABILITY,
  GENERATION_PROTOCOL,
  isGenerationUuid,
} from "@splayflo/wire";
import { atom } from "nanostores";
import type {
  MuseEventStream,
  MuseGenerationOpen,
  MuseGenerationStreamEvent,
} from "@/events/types";
import type { RequestAuthentication } from "@/session/bindAuthRequest";
import type { MuseSession } from "@/session/types";
import { createMuseGenerationAdapter } from "./createMuseGenerationAdapter";

type Mode = "bridge" | "recovery" | "server";
type Ready = {
  kind: Mode;
  scope: MuseGenerationOpen;
  signal: AbortSignal;
  upgradeRequired?: true;
};
type TransportState =
  | { kind: "reconnecting"; bridge?: GenerationCommandSession }
  | Ready;
type AdapterDeps = Parameters<typeof createMuseGenerationAdapter>[0];
type ProtectedOpen = Parameters<
  SyncedFlowStorage["generation"]["openProtected"]
>[0];
type ProtectedOutbox = {
  open: (
    scope: MuseGenerationOpen & ProtectedOpen
  ) => Promise<GenerationOutbox | null>;
  readInput: NonNullable<AdapterDeps["readProtectedInput"]>;
  send: SyncedFlowStorage["generation"]["send"];
};

const timers = {
  start(run, ms) {
    const timer = setTimeout(run, ms);
    return () => clearTimeout(timer);
  },
} satisfies StorageTimers;

function sameAddress(
  a: GenerationCommandSession,
  b: GenerationCommandSession
): boolean {
  return (
    a.personId === b.personId && a.world === b.world && a.storeId === b.storeId
  );
}

/** One tab's generation negotiation and sender, driven by its existing sync stream. */
export function createMuseGenerationTransport(deps: {
  storage: () => Pick<SyncedFlowStorage, "sync" | "idle" | "generation">;
  session: () => Pick<MuseSession, "tabPersonId" | "$state" | "waitForSignIn"> &
    RequestAuthentication;
  events: () => Pick<MuseEventStream, "listenGeneration" | "reconnect">;
  mediaFor: AdapterDeps["mediaFor"];
  allowServer?: boolean;
  protectedOutbox?: ProtectedOutbox;
  hasRetainedGeneration?: (world: string) => Promise<boolean>;
  fetchFn?: AdapterDeps["fetchFn"];
  timers?: StorageTimers;
  now?: () => number;
  isOnline?: () => boolean;
  onConnectivityChange?: (listener: () => void) => () => void;
}) {
  const $state = atom<TransportState>({ kind: "reconnecting" });
  const now = deps.now ?? Date.now;
  const isOnline = deps.isOnline ?? (() => navigator.onLine);
  const schedule = deps.timers ?? timers;
  const observers = new Set<(event: MuseGenerationStreamEvent) => void>();
  const knownWorlds = new Map<string, Set<string>>();
  const recording = new Set<string>();
  let open: MuseGenerationOpen | null = null;
  let incompatible: MuseGenerationOpen | null = null;
  let authWait: AbortController | null = null;
  let readEpoch: AbortController | null = null;
  let writeEpoch: AbortController | null = null;
  let protectedOpen: ProtectedOpen | null = null;
  let protectedCommands: {
    scope: GenerationCommandSession;
    outbox: GenerationOutbox;
  } | null = null;
  let mismatched: MuseGenerationOpen | null = null;
  // Verified authority for a bridge run already in progress. It grants
  // no new start while the stream and catch-up are unavailable.
  let bridge: GenerationCommandSession | undefined;
  let verifiedUtility: GenerationCommandSession | undefined;
  let unwatch: (() => void) | undefined;
  let unwatchFence: (() => void) | undefined;
  let cancelDue: (() => void) | undefined;
  let running = false;
  let requested = false;
  let resume = false;
  let started = false;
  let editingMode: Mode | null = null;
  let catalogRevision = 0;
  const pendingSunoActions = new Map<string, string>();
  $state.listen((state) => {
    if (state.kind !== "reconnecting") {
      editingMode = state.kind;
    }
  });

  const remember = ({ personId, world }: GenerationCommandSession) => {
    const worlds = knownWorlds.get(personId) ?? new Set<string>();
    worlds.add(world);
    knownWorlds.set(personId, worlds);
  };

  const markKnown = (scope: GenerationCommandSession) => {
    if (
      !(
        (open !== null && aligned(open) && sameAddress(open, scope)) ||
        (bridge !== undefined && sameAddress(bridge, scope))
      )
    ) {
      return;
    }
    remember(scope);
    const state = $state.get();
    bridge = undefined;
    if (state.kind === "bridge") {
      $state.set({ ...state, kind: "recovery", upgradeRequired: true });
    } else if (state.kind === "reconnecting") {
      forgetReadiness();
      refresh();
    }
    const key = JSON.stringify([scope.personId, scope.world]);
    if (recording.has(key)) {
      return;
    }
    recording.add(key);
    deps
      .storage()
      .generation.outbox()
      .then(async (own) => {
        if (own.personId === scope.personId && !own.signal.aborted) {
          await own.recordObservedGeneration(scope.world);
        } else {
          recording.delete(key);
        }
      })
      .catch(() => {
        recording.delete(key);
        console.warn("muse: could not record observed server generation");
      });
  };

  const matchesOpen = (scope: MuseGenerationOpen) => {
    if (
      open !== scope ||
      scope.signal.aborted ||
      authWait !== null ||
      mismatched === scope ||
      !isOnline()
    ) {
      return false;
    }
    const session = deps.session();
    const state = session.$state.get();
    const { world } = deps.storage().sync.$status.get();
    return (
      state.kind === "signed-in" &&
      state.me.id === scope.personId &&
      session.tabPersonId() === scope.personId &&
      world.kind === "ok" &&
      world.name === scope.world
    );
  };
  const aligned = (scope: MuseGenerationOpen) =>
    matchesOpen(scope) && deps.storage().sync.$status.get().caughtUp;

  const matchesPersonAndWorld = (scope: GenerationCommandSession) => {
    const session = deps.session();
    const state = session.$state.get();
    const { world } = deps.storage().sync.$status.get();
    return (
      state.kind === "signed-in" &&
      state.me.id === scope.personId &&
      session.tabPersonId() === scope.personId &&
      world.kind === "ok" &&
      world.name === scope.world
    );
  };

  const hasRetainedGeneration = async (world: string) => {
    try {
      return (await deps.hasRetainedGeneration?.(world)) ?? false;
    } catch {
      return true;
    }
  };

  const supportsWriterOpen = (scope: MuseGenerationOpen) =>
    deps.allowServer === true &&
    scope.unsupportedGeneration !== true &&
    scope.generation?.mode === "server" &&
    (deps.protectedOutbox === undefined
      ? scope.generation.minimumOutboxCapability === undefined
      : scope.generation.minimumOutboxCapability ===
        GENERATION_OUTBOX_CAPABILITY);

  const authenticateProtectedOpen = (scope: ProtectedOpen) =>
    protectedOpen === scope &&
    open !== null &&
    sameAddress(open, scope) &&
    open.generation === scope.generation &&
    incompatible !== open &&
    writeEpoch?.signal === scope.verification &&
    !scope.signal.aborted &&
    supportsWriterOpen(open) &&
    aligned(open);

  // Exchanges may need to send stored edits before catch-up can finish.
  // Capture the authenticated open for those writes. Run still uses session().
  const syncAuthority = async (world: string | null) => {
    const current = open;
    if (
      current !== null &&
      incompatible !== current &&
      current.world === world &&
      isGenerationUuid(current.storeId) &&
      supportsWriterOpen(current) &&
      matchesOpen(current)
    ) {
      return {
        protocol: GENERATION_PROTOCOL,
        storeId: current.storeId,
        writable: true,
      };
    }
    const bridgeAuthority = {
      protocol: GENERATION_BRIDGE_PROTOCOL,
      storeId: null,
    };
    if (current === null || current.world !== world || !matchesOpen(current)) {
      return {
        ...bridgeAuthority,
        writable: editingMode !== "recovery" && deps.allowServer !== true,
      };
    }
    const own = await deps.storage().generation.outbox();
    const blocked =
      own.personId !== current.personId ||
      own.signal.aborted ||
      !matchesOpen(current) ||
      incompatible === current ||
      current.unsupportedGeneration === true ||
      current.generation?.mode === "server" ||
      current.generation?.minimumMutationProtocol === GENERATION_PROTOCOL ||
      current.generation?.minimumOutboxCapability ===
        GENERATION_OUTBOX_CAPABILITY ||
      knownWorlds.get(current.personId)?.has(current.world) === true ||
      (await own.hasServerMode(current.world)) ||
      (await own.hasObservedGeneration(current.world)) ||
      (await hasRetainedGeneration(current.world)) ||
      (await own.list(current.world)).length > 0;
    if (blocked && matchesOpen(current)) {
      parkForCompatibility(current);
    }
    return { ...bridgeAuthority, writable: !blocked && matchesOpen(current) };
  };

  const session = () => {
    const state = $state.get();
    if (
      state.kind !== "server" ||
      state.signal.aborted ||
      writeEpoch === null ||
      writeEpoch.signal.aborted ||
      open === null ||
      !aligned(open) ||
      deps.storage().sync.$status.get().writesParked === true
    ) {
      return null;
    }
    const { personId, world, storeId } = state.scope;
    return { personId, world, storeId, signal: writeEpoch.signal };
  };

  const sunoRecoverySession = () => {
    const state = $state.get();
    if (
      deps.protectedOutbox === undefined ||
      open === null ||
      open.unsupportedGeneration === true ||
      open.generation?.mode !== "bridge" ||
      open.generation.minimumOutboxCapability !==
        GENERATION_OUTBOX_CAPABILITY ||
      state.kind === "reconnecting" ||
      state.signal.aborted ||
      !sameAddress(state.scope, open) ||
      !aligned(open)
    ) {
      return null;
    }
    return state.scope;
  };

  const emit = (event: MuseGenerationStreamEvent) => {
    for (const observer of observers) {
      try {
        observer(event);
      } catch {
        console.warn("muse: a generation observer threw");
      }
    }
  };

  const releaseSender = () => {
    cancelDue?.();
    cancelDue = undefined;
    unwatch?.();
    unwatch = undefined;
    requested = false;
    resume = false;
  };
  const parkForCompatibility = (scope: MuseGenerationOpen) => {
    remember(scope);
    incompatible = scope;
    bridge = undefined;
    protectedCommands = null;
    writeEpoch?.abort();
    releaseSender();
    $state.set({
      kind: "recovery",
      scope,
      signal: scope.signal,
      upgradeRequired: true,
    });
  };

  const forgetReadiness = () => {
    const state = $state.get();
    writeEpoch?.abort();
    writeEpoch = null;
    protectedOpen = null;
    releaseSender();
    unwatchFence?.();
    unwatchFence = undefined;
    const previous = readEpoch;
    readEpoch = null;
    previous?.abort();
    if (state.kind !== "reconnecting" || state.bridge !== bridge) {
      $state.set(
        bridge === undefined
          ? { kind: "reconnecting" }
          : { kind: "reconnecting", bridge }
      );
    }
    if (state.kind !== "reconnecting") {
      emit({ type: "lost", scope: state.scope });
    }
  };

  const wake = (fresh = false) => {
    const current = session();
    if (current === null) {
      return;
    }
    cancelDue?.();
    cancelDue = undefined;
    requested = true;
    resume ||= fresh;
    if (running) {
      return;
    }
    running = true;
    const unpark = resume;
    requested = false;
    resume = false;
    const sender = deps.protectedOutbox ?? deps.storage().generation;
    sender
      .send({ resume: unpark, signal: current.signal })
      .then(
        ({ nextAttemptAt }) => {
          if (!current.signal.aborted && nextAttemptAt !== null) {
            cancelDue = schedule.start(
              () => wake(),
              Math.max(0, nextAttemptAt - now())
            );
          }
        },
        () => {
          if (!current.signal.aborted) {
            console.warn(
              "muse: generation commands could not be read or saved"
            );
          }
        }
      )
      .finally(() => {
        running = false;
        if (requested) {
          wake();
        }
      });
  };

  const observeReadOnly = (
    scope: MuseGenerationOpen,
    epoch: AbortController
  ) => {
    if (epoch.signal.aborted || !aligned(scope)) {
      return;
    }
    writeEpoch?.abort();
    writeEpoch = null;
    protectedOpen = null;
    protectedCommands = null;
    releaseSender();
    unwatchFence?.();
    unwatchFence = undefined;
    bridge = undefined;
    const signal = AbortSignal.any([scope.signal, epoch.signal]);
    const ready = { ...scope, signal };
    $state.set({ kind: "recovery", scope: ready, signal });
    emit({ type: "open", scope: ready });
  };

  const establish = async (
    scope: MuseGenerationOpen,
    epoch: AbortController
  ) => {
    const storage = deps.storage();
    const advertised = scope.generation?.mode === "server";
    const fenced =
      scope.generation?.minimumOutboxCapability ===
      GENERATION_OUTBOX_CAPABILITY;
    if (fenced) {
      remember(scope);
    }
    const protectedSender =
      fenced &&
      supportsWriterOpen(scope) &&
      incompatible !== scope &&
      isGenerationUuid(scope.storeId) &&
      storage.sync.$status.get().writesParked !== true
        ? deps.protectedOutbox
        : undefined;
    const opening = protectedSender ? new AbortController() : null;
    let protectedOwn: GenerationOutbox | null = null;
    if (protectedSender && opening !== null) {
      writeEpoch = opening;
      const proof = {
        ...scope,
        verification: opening.signal,
        signal: AbortSignal.any([scope.signal, epoch.signal, opening.signal]),
      } satisfies ProtectedOpen;
      protectedOpen = proof;
      protectedOwn = await protectedSender.open(proof);
    }
    if (protectedSender && protectedOwn === null) {
      observeReadOnly(scope, epoch);
      return;
    }
    const own = protectedOwn ?? (await storage.generation.outbox());
    const current = () =>
      !(epoch.signal.aborted || own.signal.aborted) &&
      own.personId === scope.personId &&
      aligned(scope);
    if (!current()) {
      if (protectedSender !== undefined) {
        observeReadOnly(scope, epoch);
      }
      return;
    }
    unwatchFence = own.onCommand((world) => {
      if (world !== scope.world || !current()) {
        return;
      }
      own
        .hasObservedGeneration(world)
        .then((observed) => {
          if (observed && current()) {
            remember(scope);
            const state = $state.get();
            if (state.kind === "bridge") {
              bridge = undefined;
              $state.set({ ...state, kind: "recovery", upgradeRequired: true });
            }
          }
        })
        .catch(() => undefined);
    });
    if (
      protectedOwn === null &&
      (advertised ||
        fenced ||
        scope.generation?.minimumMutationProtocol === GENERATION_PROTOCOL)
    ) {
      await own.recordServerMode(scope.world);
    }
    let mode: Mode = "recovery";
    const canUseSender =
      supportsWriterOpen(scope) &&
      (!fenced || (protectedOwn !== null && opening?.signal.aborted === false));
    if (advertised && incompatible !== scope) {
      if (
        canUseSender &&
        (protectedOwn !== null || (await own.canSend(scope))) &&
        storage.sync.$status.get().writesParked !== true &&
        incompatible !== scope
      ) {
        mode = "server";
      }
    } else if (
      incompatible !== scope &&
      !fenced &&
      scope.unsupportedGeneration !== true &&
      scope.generation?.minimumMutationProtocol === undefined &&
      !(await own.hasServerMode(scope.world)) &&
      !(await own.hasObservedGeneration(scope.world)) &&
      !(await hasRetainedGeneration(scope.world)) &&
      (await own.list(scope.world)).length === 0 &&
      !knownWorlds.get(scope.personId)?.has(scope.world)
    ) {
      mode = "bridge";
    }
    if (!current()) {
      return;
    }
    const readSignal = AbortSignal.any([
      scope.signal,
      epoch.signal,
      own.signal,
    ]);
    const ready = { ...scope, signal: readSignal };
    if (mode === "server") {
      writeEpoch = opening ?? new AbortController();
      protectedCommands = protectedOwn === null ? null : { scope, outbox: own };
      catalogRevision += 1;
      unwatch = own.onCommand((world) => {
        if (world === scope.world) {
          wake();
        }
      });
    } else {
      protectedCommands = null;
    }
    bridge =
      mode === "bridge"
        ? {
            personId: scope.personId,
            world: scope.world,
            storeId: scope.storeId,
          }
        : undefined;
    readSignal.addEventListener(
      "abort",
      () => {
        if (readEpoch === epoch) {
          if (own.signal.aborted) {
            bridge = undefined;
          }
          forgetReadiness();
        }
      },
      { once: true }
    );
    $state.set({
      kind: mode,
      scope: ready,
      signal: readSignal,
      ...(mode === "recovery" &&
      (!(advertised && canUseSender) ||
        scope.unsupportedGeneration === true ||
        incompatible === scope ||
        deps.allowServer !== true)
        ? ({ upgradeRequired: true } satisfies Pick<Ready, "upgradeRequired">)
        : {}),
    });
    emit({ type: "open", scope: ready });
    if (mode === "server") {
      wake(true);
    } else {
      opening?.abort();
    }
  };

  const refresh = () => {
    const scope = open;
    if (bridge !== undefined && !matchesPersonAndWorld(bridge)) {
      bridge = undefined;
    }
    if (
      protectedCommands !== null &&
      !matchesPersonAndWorld(protectedCommands.scope)
    ) {
      protectedCommands = null;
    }
    if (
      verifiedUtility !== undefined &&
      !matchesPersonAndWorld(verifiedUtility)
    ) {
      verifiedUtility = undefined;
    }
    if (
      scope !== null &&
      matchesOpen(scope) &&
      (scope.generation?.mode === "server" ||
        scope.generation?.minimumMutationProtocol === GENERATION_PROTOCOL)
    ) {
      verifiedUtility = scope;
    }
    if (scope === null || !aligned(scope)) {
      forgetReadiness();
      return;
    }
    if (readEpoch !== null) {
      return;
    }
    const epoch = new AbortController();
    readEpoch = epoch;
    establish(scope, epoch).catch(() => {
      if (!epoch.signal.aborted && aligned(scope)) {
        console.warn("muse: generation mode could not be verified");
        observeReadOnly(scope, epoch);
      }
    });
  };

  const adapter = createMuseGenerationAdapter({
    idle: () => deps.storage().idle(),
    sendCanvas: (canvasId, deadlineMs) =>
      deps.storage().sync.sendCanvas(canvasId, deadlineMs),
    confirmTarget: (target, signal) =>
      deps.storage().generation.confirmTarget(target, signal),
    timers: schedule,
    readLocalMedia: (hash) => deps.storage().generation.readLocalMedia(hash),
    readProtectedInput: deps.protectedOutbox?.readInput,
    mediaFor: deps.mediaFor,
    authentication: deps.session,
    fetchFn: deps.fetchFn,
    accessFor(address, write, sunoRecovery) {
      const state = $state.get();
      if (
        state.kind === "reconnecting" ||
        state.signal.aborted ||
        open === null ||
        !aligned(open) ||
        !sameAddress(address, state.scope)
      ) {
        return null;
      }
      const writable = session();
      if (sunoRecovery === true) {
        const recovery = sunoRecoverySession();
        return write && recovery && sameAddress(address, recovery)
          ? {
              protocol: GENERATION_PROTOCOL,
              signal: recovery.signal,
              outboxCapability: GENERATION_OUTBOX_CAPABILITY,
            }
          : null;
      }
      if (write) {
        return writable === null
          ? null
          : {
              protocol: GENERATION_PROTOCOL,
              signal: writable.signal,
              ...(deps.protectedOutbox === undefined
                ? {}
                : { outboxCapability: GENERATION_OUTBOX_CAPABILITY }),
            };
      }
      return {
        protocol:
          writable === null ? GENERATION_BRIDGE_PROTOCOL : GENERATION_PROTOCOL,
        signal: state.signal,
        ...(deps.protectedOutbox === undefined ? {} : { sunoRead: true }),
      };
    },
    onBlocked(address, diagnostic, verification) {
      const scope = open;
      if (
        scope === null ||
        !sameAddress(scope, address) ||
        !aligned(scope) ||
        (verification !== undefined && verification !== writeEpoch?.signal)
      ) {
        return;
      }
      if (diagnostic === "world_mismatch") {
        mismatched = scope;
        protectedCommands = null;
        forgetReadiness();
        return;
      }
      if (diagnostic === "authentication") {
        const wait = new AbortController();
        authWait = wait;
        protectedCommands = null;
        forgetReadiness();
        deps
          .session()
          .waitForSignIn(wait.signal, null)
          .then(
            () => {
              const session = deps.session();
              const state = session.$state.get();
              if (
                authWait === wait &&
                state.kind === "signed-in" &&
                state.me.id === scope.personId &&
                session.tabPersonId() === scope.personId
              ) {
                // Discard any open received before the session was rechecked.
                open = null;
                authWait = null;
                deps.events().reconnect();
              }
            },
            () => undefined
          );
        return;
      }
      incompatible = scope;
      protectedCommands = null;
      const state = $state.get();
      // Block new requests now but let the outbox record the refusal that parked them.
      releaseSender();
      if (state.kind !== "reconnecting") {
        $state.set({
          ...state,
          kind: "recovery",
          upgradeRequired:
            diagnostic === "upgrade_required" ? true : state.upgradeRequired,
        });
      }
    },
  });

  const receive = (event: MuseGenerationStreamEvent) => {
    if (event.type === "open") {
      if (
        protectedCommands !== null &&
        (!sameAddress(protectedCommands.scope, event.scope) ||
          event.scope.unsupportedGeneration === true ||
          event.scope.generation?.mode !== "server" ||
          event.scope.generation.minimumOutboxCapability !==
            GENERATION_OUTBOX_CAPABILITY)
      ) {
        protectedCommands = null;
      }
      if (
        verifiedUtility !== undefined &&
        (!sameAddress(verifiedUtility, event.scope) ||
          event.scope.unsupportedGeneration === true)
      ) {
        verifiedUtility = undefined;
      }
      if (
        bridge !== undefined &&
        (!sameAddress(bridge, event.scope) ||
          event.scope.generation?.mode === "server" ||
          event.scope.generation?.minimumMutationProtocol ===
            GENERATION_PROTOCOL ||
          event.scope.generation?.minimumOutboxCapability ===
            GENERATION_OUTBOX_CAPABILITY ||
          event.scope.unsupportedGeneration === true)
      ) {
        bridge = undefined;
      }
      forgetReadiness();
      open = event.scope;
      incompatible = null;
      mismatched = null;
      refresh();
    } else if (event.type === "lost") {
      if (open === event.scope) {
        open = null;
        forgetReadiness();
      }
    } else {
      const state = $state.get();
      if (
        open === event.scope &&
        aligned(open) &&
        state.kind !== "reconnecting" &&
        !state.signal.aborted
      ) {
        markKnown(open);
        emit({ ...event, scope: state.scope });
      }
    }
  };

  const commandOutbox = async (world: string, operation: "stop" | "action") => {
    if (
      deps.protectedOutbox === undefined &&
      !(open?.world === world && open.generation?.minimumOutboxCapability)
    ) {
      return deps.storage().generation.outbox();
    }
    const retained = protectedCommands;
    if (
      retained === null ||
      retained.outbox.signal.aborted ||
      retained.scope.world !== world ||
      !matchesPersonAndWorld(retained.scope) ||
      !(
        session()?.world === world ||
        (operation === "stop" && $state.get().kind === "reconnecting")
      )
    ) {
      throw new Error("Cannot verify the current generation store.");
    }
    return retained.outbox;
  };

  // A rollback can observe and recover a retained Suno run. It does not open
  // the protected submission sender. The server independently checks the run.
  const recoverSuno: NonNullable<
    GenerationNodeTransport["recoverSuno"]
  > = async (request) => {
    const { session: expected, batchId, action, target, signal } = request;
    const scope = sunoRecoverySession();
    if (!(scope && sameAddress(scope, expected)) || signal.aborted) {
      throw new Error("Cannot verify the current generation store.");
    }
    const bounded = AbortSignal.any([signal, scope.signal]);
    const address = { session: scope, batchId, signal: bounded };
    const response = await adapter.read(address);
    const batch = response.kind === "reply" ? response.value : null;
    if (
      bounded.aborted ||
      sunoRecoverySession() !== scope ||
      batch?.status !== "existing" ||
      (batch.outcome !== "accepted" && batch.outcome !== "recovery") ||
      batch.batchId !== batchId ||
      batch.target.kind !== "audio" ||
      batch.runs.length !== 1 ||
      response.kind !== "reply" ||
      response.sunoAudio !== true ||
      (target !== undefined && !sameGenerationTarget(batch.target, target))
    ) {
      throw new Error("Cannot confirm the original Suno generation.");
    }
    const run = batch.runs[0];
    if (action.kind === "stop") {
      if (batch.progress.phase === "finalized") {
        return;
      }
      const stopped = await adapter.sendSunoRecovery({
        ...address,
        operation: "stop",
        body: { version: GENERATION_PROTOCOL, runIds: [run.runId] },
      });
      if (stopped.kind !== "reply") {
        throw new Error("Could not confirm Stop.");
      }
      return;
    }
    if (run.runId !== action.runId) {
      throw new Error("Cannot confirm the original Suno run.");
    }
    const owner = await deps.storage().generation.outbox();
    const existing = (await owner.list(scope.world)).find(
      (row) =>
        row.operation === "action" &&
        row.batchId === batchId &&
        row.intent.digest === batch.digest &&
        row.intent.acceptedAt === batch.acceptedAt &&
        sameGenerationTarget(row.intent.target, batch.target) &&
        row.action.runId === action.runId &&
        row.action.action === action.kind
    );
    if (
      bounded.aborted ||
      sunoRecoverySession() !== scope ||
      owner.signal.aborted ||
      owner.personId !== scope.personId
    ) {
      throw new Error("Cannot verify the current generation store.");
    }
    // Keep an uncertain action's original ID for retries during this session.
    const key = JSON.stringify([
      scope.personId,
      scope.world,
      scope.storeId,
      batchId,
      action.runId,
      action.kind,
    ]);
    const prior = pendingSunoActions.get(key);
    if (
      run.notice !== "open" &&
      !(run.delivery === "delivered" && run.notice !== "dismissed") &&
      prior === undefined &&
      existing === undefined
    ) {
      // Attention keeps a downloadable Suno result after the target is gone.
      // Only that owner-facing panel offers dismissal for a resolved receipt.
      if (target !== undefined || action.kind !== "dismiss") {
        throw new Error("The original Suno generation has no open notice.");
      }
    }
    const commandId =
      prior ??
      (existing?.operation === "action"
        ? existing.action.commandId
        : crypto.randomUUID());
    pendingSunoActions.set(key, commandId);
    const result = await adapter.sendSunoRecovery({
      ...address,
      operation: "action",
      body: { commandId, runId: action.runId, action: action.kind },
    });
    if (result.kind !== "reply") {
      throw new Error("Could not confirm the Suno recovery action.");
    }
    pendingSunoActions.delete(key);
  };

  return {
    $state,
    authenticateProtectedOpen,
    syncAuthority,
    utilityProtocol: (personId: string | null) =>
      verifiedUtility !== undefined &&
      verifiedUtility.personId === personId &&
      matchesPersonAndWorld(verifiedUtility)
        ? GENERATION_PROTOCOL
        : GENERATION_BRIDGE_PROTOCOL,
    // A verified writer keeps its offline edits during a same-session reconnect.
    // On the first open there is no such authority to retain.
    isReadOnly: () =>
      editingMode === "recovery" ||
      (deps.allowServer === true && editingMode === null),
    isReadOnlyAtOpen: () =>
      editingMode === "recovery" ||
      (deps.allowServer === true && $state.get().kind === "reconnecting"),
    onEditingModeChange: (listener: (mode: Mode) => void) =>
      $state.listen((state) => {
        if (state.kind !== "reconnecting") {
          listener(state.kind);
        }
      }),
    syncUpgradeRequired: (
      personId: string | null,
      world: string | null,
      protocol: number,
      storeId: string | null
    ) => {
      const scope = open;
      if (
        scope !== null &&
        scope.personId === personId &&
        scope.world === world &&
        matchesOpen(scope) &&
        (protocol === GENERATION_PROTOCOL
          ? scope.storeId === storeId
          : !supportsWriterOpen(scope))
      ) {
        parkForCompatibility(scope);
        deps
          .storage()
          .generation.outbox()
          .then(async (own) => {
            if (own.personId === scope.personId && !own.signal.aborted) {
              await own.recordObservedGeneration(scope.world);
            }
          })
          .catch(() => undefined);
      }
    },
    remote: adapter.remote,
    session,
    sunoRecoverySession,
    recoverSuno,
    sunoCatalogSession: () => {
      const current = protectedCommands === null ? null : session();
      return current === null ? null : { ...current, catalogRevision };
    },
    protocol: (world: string | null) =>
      session()?.world === world
        ? GENERATION_PROTOCOL
        : GENERATION_BRIDGE_PROTOCOL,
    read: adapter.read,
    text: adapter.text,
    attention: adapter.attention,
    wake,
    start: () => {
      if (started) {
        return () => undefined;
      }
      started = true;
      const offStatus = deps
        .storage()
        .sync.$status.listen((status, previous) => {
          if (
            deps.protectedOutbox !== undefined &&
            status.writesParked !== previous?.writesParked
          ) {
            if (status.writesParked === true) {
              protectedCommands = null;
            }
            forgetReadiness();
          }
          refresh();
        });
      const offSession = deps.session().$state.listen((state, previous) => {
        if (
          state.kind !== "signed-in" ||
          (previous?.kind === "signed-in" && state.me.id !== previous.me.id)
        ) {
          editingMode = null;
          recording.clear();
          pendingSunoActions.clear();
          verifiedUtility = undefined;
        }
        if (
          state.kind === "signed-in" &&
          previous?.kind === "signed-in" &&
          (state.me.id !== previous.me.id || state.me.role !== previous.me.role)
        ) {
          bridge = undefined;
          verifiedUtility = undefined;
          protectedCommands = null;
          forgetReadiness();
        }
        refresh();
      });
      const offStream = deps.events().listenGeneration(receive);
      // The event stream can survive a short loss of network reachability.
      // Re-establish the write epoch even when there is no new stream open.
      const offConnectivity = deps.onConnectivityChange?.(() => {
        if (isOnline()) {
          refresh();
          wake(true);
        } else {
          forgetReadiness();
        }
      });
      return () => {
        offConnectivity?.();
        offStream();
        offSession();
        offStatus();
        authWait?.abort();
        authWait = null;
        open = null;
        bridge = undefined;
        verifiedUtility = undefined;
        protectedCommands = null;
        pendingSunoActions.clear();
        forgetReadiness();
        editingMode = null;
        started = false;
      };
    },
    listen: (observer: (event: MuseGenerationStreamEvent) => void) => {
      observers.add(observer);
      const state = $state.get();
      if (state.kind !== "reconnecting") {
        queueMicrotask(() => {
          if (
            observers.has(observer) &&
            !state.signal.aborted &&
            $state.get() === state
          ) {
            observer({ type: "open", scope: state.scope });
          }
        });
      }
      return () => {
        observers.delete(observer);
      };
    },
    markKnown,
    enqueueStop: (...args: Parameters<GenerationOutbox["enqueueStop"]>) => {
      const frozen = structuredClone(args);
      return commandOutbox(frozen[0], "stop").then((own) =>
        own.enqueueStop(...frozen)
      );
    },
    enqueueAction: (...args: Parameters<GenerationOutbox["enqueueAction"]>) => {
      const frozen = structuredClone(args);
      return commandOutbox(frozen[0], "action").then((own) =>
        own.enqueueAction(...frozen)
      );
    },
  };
}
