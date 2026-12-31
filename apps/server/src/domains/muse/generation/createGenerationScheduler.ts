import { logEvent } from "@/core/logEvent";
import { announceGenerationBatch } from "./announceGenerationBatch";
import { GENERATION_TEXT_WIDTH } from "./createGenerationTextWorker";
import { deliverGenerationCancellation } from "./deliverGenerationCancellation";
import {
  deliverGenerationResult,
  finishGenerationBatch,
} from "./deliverGenerationResult";
import {
  dispatchGenerationRun,
  GENERATION_MEDIA_WIDTH,
  type GenerationDispatchDeps,
} from "./dispatchGenerationRun";
import {
  dispatchGenerationText,
  type TextDispatchDeps,
} from "./dispatchGenerationText";
import { observeGenerationMedia } from "./observeGenerationMedia";
import {
  type PrepareGenerationResultDeps,
  prepareGenerationResult,
} from "./prepareGenerationResult";

const RESCAN_MS = 60_000;
const RESULT_PREPARATION_WIDTH = 2;

/** A detached wakeup scans persisted work. Claims, width and capacity stay
 * authoritative in SQLite even when another scheduler scans the same rows. */
export function createGenerationScheduler(
  deps: GenerationDispatchDeps & {
    defer?: (work: () => void) => void;
    intervalMs?: number;
    retainCandidates?: PrepareGenerationResultDeps["retainCandidates"];
    announceJob?: (runId: string) => void;
    text?: TextDispatchDeps;
  }
) {
  const defer =
    deps.defer ??
    ((work) => {
      setTimeout(work, 0).unref();
    });
  const tasks = new Map<
    string,
    {
      batchId: string;
      personId: string;
      done: Promise<void>;
      kind: "media" | "text";
    }
  >();
  const preparations = new Map<string, Promise<void>>();
  const deliveries = new Map<string, Promise<void>>();
  const cancellations = new Map<string, Promise<void>>();
  const cancelRetryAt = new Map<string, number>();
  const world = deps.sync.world;
  let started = false;
  let scheduled = false;
  let timer: ReturnType<typeof setInterval> | undefined;

  const observe = (runId: string) => {
    const owner = deps.store.mediaOwner(world, runId);
    if (owner) {
      observeGenerationMedia(deps, owner, runId);
    }
  };
  function prepare() {
    for (const { runId, personId } of deps.store.mediaResultWork(world)) {
      if (preparations.size >= RESULT_PREPARATION_WIDTH) {
        break;
      }
      if (preparations.has(runId)) {
        continue;
      }
      let progressed = false;
      const done = prepareGenerationResult(deps, { personId, world }, runId)
        .then((changed) => {
          progressed = changed;
        })
        .catch(() => {
          logEvent("ERROR", `generation preparation interrupted ${runId}`);
        })
        .finally(() => {
          preparations.delete(runId);
          if (progressed) {
            wake();
          }
        });
      preparations.set(runId, done);
    }
  }
  function scan() {
    if (!started) {
      return;
    }
    for (const { runId } of deps.store.mediaWork(world, "observe")) {
      observe(runId);
    }
    for (const [runId, retryAt] of cancelRetryAt) {
      if (retryAt <= Date.now()) {
        cancelRetryAt.delete(runId);
      }
    }
    if (deps.mediaWorker.cancelGeneration) {
      for (const { runId, batchId, personId } of deps.store.stoppedMediaWork(
        world
      )) {
        if (cancellations.size >= RESULT_PREPARATION_WIDTH) {
          break;
        }
        if (cancellations.has(runId) || cancelRetryAt.has(runId)) {
          continue;
        }
        const owner = { personId, world };
        const done = deliverGenerationCancellation(deps, owner, batchId, runId)
          .then((settled) => {
            if (!settled) {
              cancelRetryAt.set(runId, Date.now() + RESCAN_MS);
            }
            observe(runId);
          })
          .catch(() => {
            cancelRetryAt.set(runId, Date.now() + RESCAN_MS);
            logEvent("ERROR", `generation cancellation interrupted ${runId}`);
          })
          .finally(() => {
            cancellations.delete(runId);
            wake();
          });
        cancellations.set(runId, done);
      }
    }
    prepare();
    for (const { runId, personId, batchId } of deps.store.deliveryWork(world)) {
      if (deliveries.size >= RESULT_PREPARATION_WIDTH) {
        break;
      }
      if (deliveries.has(runId)) {
        continue;
      }
      const owner = { personId, world };
      let progressed = false;
      const done = Promise.resolve()
        .then(() => deliverGenerationResult(deps, owner, runId))
        .then((changed) => {
          progressed = changed;
          if (changed) {
            announceGenerationBatch(deps, owner, batchId);
          }
        })
        .catch(() => {
          logEvent("ERROR", `generation delivery interrupted ${runId}`);
        })
        .finally(() => {
          deliveries.delete(runId);
          if (progressed) {
            wake();
          }
        });
      deliveries.set(runId, done);
    }
    for (const { batchId, personId } of deps.store.finalizationWork(world)) {
      try {
        const owner = { personId, world };
        if (finishGenerationBatch(deps, owner, batchId)) {
          announceGenerationBatch(deps, owner, batchId);
        }
      } catch {
        logEvent("ERROR", `generation finalization interrupted ${batchId}`);
      }
    }
    if (deps.sync.generation?.mode !== "server") {
      return;
    }
    scheduleDispatch(
      "media",
      deps.store.mediaWork(world, "waiting"),
      GENERATION_MEDIA_WIDTH,
      deps.store.runningMediaCount,
      (owner, runId) => dispatchGenerationRun(deps, owner, runId)
    );
    const text = deps.text;
    if (text) {
      scheduleDispatch(
        "text",
        deps.store.waitingTextWork(world),
        GENERATION_TEXT_WIDTH,
        deps.store.runningTextCount,
        (owner, runId) =>
          dispatchGenerationText(
            { ...deps, ...text, isSchedulerRunning: () => started },
            owner,
            runId
          )
      );
    }
  }
  function scheduleDispatch(
    kind: "media" | "text",
    waiting: readonly { runId: string; batchId: string; personId: string }[],
    width: number,
    runningCount: typeof deps.store.runningMediaCount,
    dispatch: (
      owner: { personId: string; world: string },
      runId: string
    ) => Promise<boolean>
  ) {
    const prepared = new Map<string, number>();
    for (const [runId, task] of tasks) {
      const { batchId, personId } = task;
      if (
        task.kind === kind &&
        deps.store.getRun({ personId, world }, runId)?.execution === "waiting"
      ) {
        prepared.set(batchId, (prepared.get(batchId) ?? 0) + 1);
      }
    }
    for (const { runId, batchId, personId } of waiting) {
      const owner = { personId, world };
      const inFlight = prepared.get(batchId) ?? 0;
      if (
        tasks.has(runId) ||
        runningCount(owner, batchId) + inFlight >= width
      ) {
        continue;
      }
      prepared.set(batchId, inFlight + 1);
      let progressed = false;
      const done = dispatch(owner, runId)
        .then((changed) => {
          progressed = changed;
        })
        .catch(() => {
          logEvent("ERROR", `generation dispatch interrupted ${runId}`);
        })
        .finally(() => {
          tasks.delete(runId);
          if (progressed) {
            wake();
          }
        });
      tasks.set(runId, { batchId, personId, done, kind });
    }
  }
  function wake() {
    if (!started || scheduled) {
      return;
    }
    scheduled = true;
    defer(() => {
      scheduled = false;
      try {
        scan();
      } catch {
        logEvent("ERROR", "generation scan failed");
      }
    });
  }
  return {
    /** Run before boot's cleanup and before admitting scheduler wakeups. */
    start() {
      if (started) {
        return;
      }
      for (const { runId } of deps.store.mediaWork(world, "observe")) {
        observe(runId);
      }
      started = true;
      timer = setInterval(wake, deps.intervalMs ?? RESCAN_MS);
      timer.unref();
      wake();
    },
    wake,
    stopText: (personId: string, runId: string) =>
      deps.text?.textWorker.stop(personId, runId),
    stopMediaPreparation: (runId: string) =>
      deps.mediaWorker.stopGenerationPreparation?.(runId),
    watchResult: (runId: string) =>
      deps.mediaWorker.watchGenerationResult?.(runId),
    onJobChange(jobId: string) {
      if (!started) {
        return;
      }
      // A legacy completion can free capacity for a linked child.
      wake();
      try {
        observe(jobId);
      } catch {
        logEvent("ERROR", `generation media observation failed ${jobId}`);
      }
    },
    stop() {
      started = false;
      clearInterval(timer);
      deps.text?.textWorker.interrupt();
    },
    async idle() {
      await Promise.all([
        ...[...tasks.values()].map(({ done }) => done),
        ...preparations.values(),
        ...deliveries.values(),
        ...cancellations.values(),
      ]);
    },
  };
}
