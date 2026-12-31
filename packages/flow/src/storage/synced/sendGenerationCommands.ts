import { decodeGenerationAck, GENERATION_PROTOCOL } from "@splayflo/wire";
import { nextPollDelayMs } from "@/nodes/llm/nextPollDelayMs";
import type { StorageTimers } from "@/storage/types";
import {
  GENERATION_COMMAND_DEADLINE_MS,
  GENERATION_COMMAND_MAX_FAILURES,
} from "./constants";
import { isGenerationStoreId } from "./readGenerationCommand";
import {
  confirmsGenerationStop,
  matchesGenerationObservation,
} from "./readGenerationCommandReply";
import type {
  GenerationCommand,
  GenerationCommandRemote,
  GenerationCommandSession,
  GenerationOutbox,
  GenerationRemoteFailure,
  GenerationRemoteReply,
} from "./types";

const DEFAULT_TIMERS = {
  start: (run, ms) => {
    const timer = setTimeout(run, ms);
    return () => clearTimeout(timer);
  },
} satisfies StorageTimers;

type SessionGate = { verification?: AbortSignal; block: AbortController };
const sessionGates = new WeakMap<GenerationOutbox, Map<string, SessionGate>>();

function sessionGate(
  outbox: GenerationOutbox,
  world: string,
  verification?: AbortSignal
): SessionGate | null {
  const gates = sessionGates.get(outbox) ?? new Map<string, SessionGate>();
  sessionGates.set(outbox, gates);
  const previous = gates.get(world);
  if (previous && previous.verification === verification) {
    return previous;
  }
  if (
    previous &&
    (verification === undefined || previous.verification?.aborted === false)
  ) {
    return null;
  }
  const gate = { verification, block: new AbortController() };
  gates.set(world, gate);
  return gate;
}

function untilAbort<T>(
  signal: AbortSignal,
  call: () => Promise<T>
): Promise<T> {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const abort = () => reject(signal.reason);
    signal.addEventListener("abort", abort, { once: true });
    (async () => await call())()
      .then(resolve, reject)
      .finally(() => {
        signal.removeEventListener("abort", abort);
      });
  });
}

async function request<Reply>(
  call: (signal: AbortSignal) => Promise<Reply>,
  signal: AbortSignal,
  timers: StorageTimers
): Promise<Reply | GenerationRemoteFailure> {
  const deadline = new AbortController();
  const stop = timers.start(
    () => deadline.abort(),
    GENERATION_COMMAND_DEADLINE_MS
  );
  const combined = AbortSignal.any([signal, deadline.signal]);
  try {
    return await untilAbort(combined, () => call(combined));
  } catch {
    return {
      kind: "retry",
      diagnostic: deadline.signal.aborted ? "deadline" : "transport_error",
    };
  } finally {
    stop();
  }
}

function send(
  remote: GenerationCommandRemote,
  row: GenerationCommand,
  session: GenerationCommandSession,
  signal: AbortSignal
): Promise<GenerationRemoteReply> {
  const base = { session, batchId: row.batchId, signal };
  if (
    row.firstAttempt === null ||
    (row.firstAttempt.storeId !== session.storeId &&
      row.operation !== "stop" &&
      !(row.operation === "action" && row.retryStoreId === session.storeId))
  ) {
    return Promise.reject(
      new Error("Generation command has no matching store binding")
    );
  }
  switch (row.operation) {
    case "submit":
      return remote.send({
        ...base,
        operation: "submit",
        body: { ...row.intent, firstAttemptStoreId: row.firstAttempt.storeId },
        ...(row.model3dCreationRevision === undefined
          ? {}
          : { model3dCreationRevision: row.model3dCreationRevision }),
      });
    case "stop":
      return remote.send({
        ...base,
        operation: "stop",
        body: {
          version: GENERATION_PROTOCOL,
          runIds:
            "children" in row.intent
              ? row.intent.children.map(({ runId }) => runId)
              : row.intent.runs.map(({ runId }) => runId),
        },
      });
    case "action":
      return remote.send({ ...base, operation: "action", body: row.action });
    default:
      return Promise.reject(new Error("Unknown generation command"));
  }
}

/**
 * One send pass for the captured person/world/store. The owner of the
 * transport can use the returned due time to schedule another pass. An
 * open/reconnect or explicit send can resume parked rows. Duplicate sends
 * keep their original IDs and a Stop can supersede a submit at any await.
 */
export async function sendGenerationCommands({
  outbox,
  session,
  remote,
  signal: callerSignal,
  verifiedSession,
  resume = false,
  now = Date.now,
  timers = DEFAULT_TIMERS,
}: {
  outbox: GenerationOutbox;
  session: GenerationCommandSession;
  remote: GenerationCommandRemote;
  signal?: AbortSignal;
  /** Stable until the authenticated, matched sync open is no longer valid. */
  verifiedSession?: AbortSignal;
  resume?: boolean;
  now?: () => number;
  timers?: StorageTimers;
}): Promise<{ nextAttemptAt: number | null }> {
  const outside = AbortSignal.any([
    outbox.signal,
    ...(callerSignal === undefined ? [] : [callerSignal]),
    ...(verifiedSession === undefined ? [] : [verifiedSession]),
  ]);
  const { personId, world, storeId } = session;
  if (
    outside.aborted ||
    personId !== outbox.personId ||
    !isGenerationStoreId(storeId) ||
    !(await outbox.canSend(session)) ||
    outside.aborted
  ) {
    return { nextAttemptAt: null };
  }
  const gate = sessionGate(outbox, world, verifiedSession);
  if (gate === null || gate.block.signal.aborted) {
    return { nextAttemptAt: null };
  }
  const signal = AbortSignal.any([outside, gate.block.signal]);
  const captured = { personId, world, storeId };
  const fail = (
    row: GenerationCommand,
    { kind, diagnostic }: GenerationRemoteFailure,
    missingFromStore?: string
  ) => {
    const failures =
      kind === "blocked"
        ? row.failures
        : row.retryAt === null
          ? 1
          : row.failures + 1;
    const prerequisiteUnavailable =
      outbox.inputRetention === "protected" &&
      (diagnostic === "input_not_saved" || diagnostic === "target_gone");
    return outbox.noteFailure(row, {
      failures,
      lastDiagnostic: diagnostic,
      ...(missingFromStore === undefined ? {} : { missingFromStore }),
      retryAt:
        kind === "blocked" ||
        prerequisiteUnavailable ||
        failures >= GENERATION_COMMAND_MAX_FAILURES
          ? null
          : now() + nextPollDelayMs(failures - 1),
    });
  };

  const report = async (
    row: GenerationCommand,
    failure: GenerationRemoteFailure
  ) => {
    if (failure.kind === "blocked") {
      gate.block.abort();
    }
    await fail(row, failure);
    if (failure.kind === "blocked") {
      remote.onParked?.(captured, failure.diagnostic, verifiedSession);
    }
  };

  const process = async (
    row: GenerationCommand,
    attemptSignal: AbortSignal
  ) => {
    if (attemptSignal.aborted) {
      return;
    }
    const differentStore =
      row.firstAttempt !== null && row.firstAttempt.storeId !== storeId;
    const checkStop =
      row.operation === "stop" &&
      (differentStore ||
        (!("children" in row.intent) &&
          ("recovery" in row.intent ||
            row.intent.acceptedStoreId !== storeId)));
    const checkAction =
      row.operation === "action" &&
      differentStore &&
      row.retryStoreId === storeId;
    let confirmedStop = false;
    let confirmedAction = false;
    let observationRetry: GenerationRemoteFailure | undefined;
    const read = remote.read;
    if (
      read &&
      ((row.firstAttempt !== null && row.operation === "submit") ||
        checkStop ||
        checkAction)
    ) {
      // Recovery by ID can outlive the target needed by preparation.
      const observed = await request(
        (readSignal) =>
          read({ session: captured, batchId: row.batchId, signal: readSignal }),
        attemptSignal,
        timers
      );
      if (attemptSignal.aborted) {
        return;
      }
      if (observed.kind === "blocked") {
        await report(row, observed);
        return;
      }
      if (
        observed.kind === "missing" &&
        differentStore &&
        row.operation !== "action" &&
        "children" in row.intent
      ) {
        await fail(
          row,
          { kind: "blocked", diagnostic: "store_reset" },
          storeId
        );
        return;
      }
      if (row.operation === "action") {
        if (observed.kind === "retry") {
          await fail(row, observed);
          return;
        }
        const reply =
          observed.kind === "reply"
            ? decodeGenerationAck(observed.value)
            : null;
        confirmedAction =
          reply?.status === "existing" &&
          (reply.outcome === "accepted" || reply.outcome === "recovery") &&
          matchesGenerationObservation(row.intent, reply) &&
          reply.runs.some(({ runId }) => runId === row.action.runId);
      } else if (row.operation === "stop") {
        if (observed.kind === "retry") {
          await fail(row, observed);
          return;
        }
        if (observed.kind === "reply") {
          const reply = decodeGenerationAck(observed.value);
          if (reply?.status === "existing") {
            if (reply.outcome === "accepted" || reply.outcome === "recovery") {
              confirmedStop = await confirmsGenerationStop(row, reply);
            } else if (
              (reply.outcome === "prevented" || reply.outcome === "refused") &&
              (await outbox.settle(row, reply, attemptSignal)) !== "invalid"
            ) {
              return;
            }
          }
          if (!(confirmedStop || attemptSignal.aborted)) {
            await fail(row, { kind: "retry", diagnostic: "invalid_reply" });
            return;
          }
        }
      } else if (observed.kind === "reply") {
        const reply = decodeGenerationAck(observed.value);
        if (
          reply?.status === "existing" &&
          reply.outcome === "recovery" &&
          reply.batchId === row.batchId
        ) {
          // The owner can read this receipt. It cannot acknowledge an
          // immutable command or establish its original store identity.
          await fail(row, { kind: "blocked", diagnostic: "store_reset" });
          return;
        }
        if (
          (await outbox.settle(row, observed.value, attemptSignal)) !==
          "invalid"
        ) {
          return;
        }
        if (differentStore) {
          await fail(row, { kind: "retry", diagnostic: "invalid_reply" });
          return;
        }
      } else if (differentStore && observed.kind === "retry") {
        await fail(row, observed);
        return;
      } else if (observed.kind === "retry") {
        observationRetry = observed;
      }
    }
    if (attemptSignal.aborted) {
      return;
    }
    if ((differentStore || checkStop) && !(confirmedStop || confirmedAction)) {
      await fail(row, { kind: "blocked", diagnostic: "store_reset" });
      return;
    }
    if (row.operation === "submit" && remote.prepare) {
      const prepare = remote.prepare;
      const prepared = await untilAbort(attemptSignal, () =>
        prepare({
          session: captured,
          batchId: row.batchId,
          signal: attemptSignal,
          command: row,
        })
      ).catch(
        () =>
          ({
            kind: "retry",
            diagnostic: "prerequisites_unavailable",
          }) satisfies GenerationRemoteFailure
      );
      if (attemptSignal.aborted) {
        return;
      }
      if (prepared.kind !== "ready") {
        await report(
          row,
          (prepared.diagnostic === "target_gone"
            ? observationRetry
            : undefined) ?? prepared
        );
        return;
      }
    }

    const attempt = await outbox.beginAttempt(
      captured,
      row,
      resume,
      now(),
      confirmedStop,
      confirmedAction
    );
    if (attempt === null || attemptSignal.aborted) {
      return;
    }
    const answer = await request(
      (sendSignal) => send(remote, attempt, captured, sendSignal),
      attemptSignal,
      timers
    );
    if (attemptSignal.aborted) {
      return;
    }
    if (answer.kind === "reply") {
      if (
        (await outbox.settle(attempt, answer.value, attemptSignal)) ===
          "invalid" &&
        !attemptSignal.aborted
      ) {
        await fail(attempt, { kind: "retry", diagnostic: "invalid_reply" });
      }
    } else {
      await report(attempt, answer);
    }
  };

  const due = (row: GenerationCommand) =>
    resume || (row.retryAt !== null && row.retryAt <= now());

  // One independent Stop pass per sender. A parked or aborted session
  // invalidates both lanes. The same-batch watcher still interrupts submit.
  let stopPass: Promise<void> | null = null;
  let stopsRequested = false;
  const scannedStops = new Map<string, number>();
  const requestStops = () => {
    stopsRequested = true;
    stopPass ??= Promise.resolve().then(async () => {
      try {
        while (stopsRequested && !signal.aborted) {
          stopsRequested = false;
          for (const row of await outbox.listRunnable(world)) {
            if (signal.aborted) {
              return;
            }
            if (
              row.operation === "stop" &&
              due(row) &&
              scannedStops.get(row.batchId) !== row.revision
            ) {
              scannedStops.set(row.batchId, row.revision);
              await process(row, signal);
            }
          }
        }
      } finally {
        stopPass = null;
      }
    });
    return stopPass;
  };
  const off = outbox.onCommand((changedWorld) => {
    if (changedWorld === world && !signal.aborted) {
      requestStops().catch(() => undefined);
    }
  });
  try {
    await requestStops();
    for (const row of await outbox.listRunnable(world)) {
      if (signal.aborted) {
        return { nextAttemptAt: null };
      }
      if (row.operation === "stop" || !due(row)) {
        continue;
      }
      if (row.operation !== "submit") {
        await process(row, signal);
        continue;
      }
      const watch = await outbox.watchSubmit(row);
      try {
        await process(row, AbortSignal.any([signal, watch.signal]));
      } finally {
        watch.unwatch();
      }
      if (watch.signal.aborted && !signal.aborted) {
        await requestStops();
      }
    }
    await requestStops();
  } finally {
    off();
  }

  if (signal.aborted) {
    return { nextAttemptAt: null };
  }
  let nextAttemptAt: number | null = null;
  for (const { retryAt } of await outbox.listRunnable(world)) {
    if (
      retryAt !== null &&
      (nextAttemptAt === null || retryAt < nextAttemptAt)
    ) {
      nextAttemptAt = retryAt;
    }
  }
  return { nextAttemptAt };
}
