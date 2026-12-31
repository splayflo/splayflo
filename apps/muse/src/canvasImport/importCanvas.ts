import {
  CanvasDeletedError,
  CanvasListUnreadableError,
  CanvasReplaceRefusedError,
  CLOSE_WAIT_MS,
  closeFlowCanvas,
  mediaLedgerJobIds,
  type PreparedCanvas,
  prepareCanvasForAdoption,
  type ReplaceRefusal,
  type StorageTimers,
  TabInertError,
} from "@splayflo/flow";
import { sharedCanvasRevision } from "@splayflo/sync";
import { chooseImportId } from "./chooseImportId";
import { IMPORTED_CANVAS_NAME } from "./constants";
import { readCanvasImport } from "./readCanvasImport";
import type {
  CanvasImportFile,
  CanvasImportOutcome,
  CanvasImportStop,
  CanvasImportStorage,
  ImportCanvasDeps,
  ImportIdChoice,
} from "./types";

const STOP_OF_REFUSAL: Record<ReplaceRefusal, CanvasImportStop> = {
  "baseline-mismatch": "baseline-mismatch",
  "replacement-completed": "replacement-completed",
  "replacement-invalid": "replacement-invalid",
  "replacement-pending": "replacement-pending",
  "replacement-too-large": "replacement-too-large",
  shared: "shared",
  deleted: "deleted",
  "generation-active": "generation-active",
  "not-current": "not-current",
  "open-elsewhere": "open-elsewhere",
  unreadable: "unreadable-canvas",
  unsaved: "unsaved",
};

function stopped(reason: CanvasImportStop): CanvasImportOutcome {
  return { kind: "stopped", reason };
}

/** The import's stop for an adoption that refused, or null for any other failure. */
function stopOfAdoption(error: unknown): CanvasImportStop | null {
  if (error instanceof TabInertError) {
    return "signing-out";
  }
  if (error instanceof CanvasReplaceRefusedError) {
    return STOP_OF_REFUSAL[error.refusal];
  }
  if (error instanceof CanvasDeletedError) {
    return "deleted";
  }
  return null;
}

/**
 * Stores every picked media file (sync spec §12, Import step 4; `media.put`
 * queues it for upload), with the type the exporting browser stored it
 * with, and answers the names of those whose bytes are not the asset the
 * manifest names: the canvas would refer to a file it does not hold.
 */
async function putFiles(
  storage: CanvasImportStorage,
  files: readonly CanvasImportFile[],
  onStoredAsset: ImportCanvasDeps["onStoredAsset"]
): Promise<string[]> {
  const mismatched: string[] = [];
  for (const { assetId, type, file } of files) {
    const blob = new Blob([file], { type });
    const hash = await storage.media.put(blob);
    if (hash !== assetId) {
      mismatched.push(file.name);
    } else {
      onStoredAsset?.(assetId, blob);
    }
  }
  return mismatched;
}

/** True once `closed` resolves, false when `ms` ran out first on `timers`. */
function resolvesInTime(
  closed: Promise<void>,
  timers: StorageTimers,
  ms: number
): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const cancel = timers.start(() => resolve(false), ms);
    closed.then(
      () => {
        cancel();
        resolve(true);
      },
      (error: unknown) => {
        cancel();
        reject(error);
      }
    );
  });
}

/**
 * Replace's refusals as the storage answers them now (`replaceRefusal`), or
 * `signing-out` while a sign-out keeps the tab inert, which the storage asks
 * in the turn it answers (sync spec §12).
 */
async function refusalNow(
  storage: Pick<CanvasImportStorage, "canvases">,
  canvasId: string
): Promise<CanvasImportStop | null> {
  try {
    const refusal = await storage.canvases.replaceRefusal(canvasId);
    return refusal === null ? null : STOP_OF_REFUSAL[refusal];
  } catch (error) {
    if (error instanceof TabInertError) {
      return "signing-out";
    }
    throw error;
  }
}

/** Every job the canvas's ledgers hold, as the account holds it now. */
async function jobsOf(
  storage: CanvasImportStorage,
  canvasId: string
): Promise<string[]> {
  const loaded = await storage.canvases.load(canvasId);
  return loaded.kind === "present"
    ? loaded.value.snapshot.nodes.flatMap((node) =>
        mediaLedgerJobIds(node.data)
      )
    : [];
}

/** What the last checks before a Replace answer: the jobs to cancel, or why it stops. */
type ReplaceReadiness =
  | { kind: "ready"; jobIds: string[] }
  | { kind: "stopped"; reason: CanvasImportStop }
  | { kind: "dropped" };

/**
 * The last checks before a Replace sends anything (sync spec §12, Import
 * step 3). When this tab has the canvas open: Replace's refusals again, now
 * that the person has answered, then its close in place (`closeFlowCanvas`;
 * `idle()`, a failed save stopping it; `whenClosed` within the delete's
 * `CLOSE_WAIT_MS`). Then the canvas's jobs are read again: a run started
 * while the files were stored (in this tab before the close stopped its
 * runs, or on another device) is asked about now ("stop them and replace
 * it?"), a no dropping the Replace, and the jobs to cancel are every job
 * asked about. Last, the refusals once more, the inert state among them,
 * in the turn the cancels leave: a sign-out begun meanwhile stops it. A
 * canvas it closed is reopened when it stops, is dropped or throws, through
 * the storage's reopen, which waits out a sign-out (§12); never when it
 * stops because the canvas was deleted, whose close is the deletion's.
 */
async function readyToReplace(
  storage: CanvasImportStorage,
  canvasId: string,
  asked: readonly string[],
  deps: Pick<ImportCanvasDeps, "ask" | "timers">
): Promise<ReplaceReadiness> {
  const open = storage.canvases.sessionStatus(canvasId).get() !== "none";
  if (open) {
    const refusal = await refusalNow(storage, canvasId);
    if (refusal !== null) {
      return { kind: "stopped", reason: refusal };
    }
    closeFlowCanvas(canvasId);
  }
  const readiness = await (async (): Promise<ReplaceReadiness> => {
    if (open) {
      if ((await storage.idle()).failed) {
        return { kind: "stopped", reason: "unsaved" };
      }
      const closed = await resolvesInTime(
        storage.canvases.whenClosed(canvasId),
        deps.timers,
        CLOSE_WAIT_MS
      );
      if (!closed) {
        return { kind: "stopped", reason: "still-closing" };
      }
    }
    const now = await jobsOf(storage, canvasId);
    const unasked = now.filter((jobId) => !asked.includes(jobId));
    if (unasked.length > 0 && !(await deps.ask.stopRuns())) {
      return { kind: "dropped" };
    }
    const stop = await refusalNow(storage, canvasId);
    return stop === null
      ? { kind: "ready", jobIds: [...asked, ...unasked] }
      : { kind: "stopped", reason: stop };
  })().catch((error: unknown) => {
    if (open) {
      storage.canvases.reopen(canvasId);
    }
    throw error;
  });
  if (
    open &&
    readiness.kind !== "ready" &&
    !(readiness.kind === "stopped" && readiness.reason === "deleted")
  ) {
    storage.canvases.reopen(canvasId);
  }
  return readiness;
}

/**
 * Import canvas (sync spec §12, Import steps 1-6; row 16): an export's files
 * (`manifest.json` and its media, as the orb's Export canvas writes them)
 * become a canvas of the person's account.
 *
 * 1. Only over a current list ("Importing needs a connection").
 * 2. The manifest is read and checked (`readCanvasImport`); a media file not
 *    picked is listed in the outcome and the import goes on; a null name is
 *    "Imported canvas", and the canvas is created now.
 * 3. The id (`chooseImportId`): the export's own when the account lacks it,
 *    a copy for one deleted, otherwise the person's Replace or Copy.
 * 4. Once the model catalog has loaded, the canvas is prepared under that id
 *    (`prepareCanvasForAdoption`, `ledgers: "strip"`, `sourceCanvasId` the
 *    manifest's id, which a copy's new id rewrites in every record), and a
 *    history that cannot be read is asked about ("Import it without them?").
 * 5. A Replace over job ledgers asks "stop them and replace it?".
 * 6. The files are stored (`media.put`).
 * 7. A Replace runs its refusals again, closes the canvas open in this tab
 *    (a failed save stops it), reads the canvas's jobs again and asks about
 *    any started since the question (a no drops it), and runs the refusals
 *    once more, the inert state among them. The adoption starts one cancel
 *    for every job asked about inside the final Replace reservation, and none
 *    is waited for or retried. A tab a sign-out made inert imports nothing
 *    ("signing-out").
 * 8. `adopt`, `new` or `replace`. Its offer pass offers the files (§11), and
 *    a Replace reopens the canvas whatever the outcome. An id this device
 *    deleted, which the server had not heard of, takes a copy.
 *
 * Everything that can stop a Replace runs before its first cancel, so a
 * Replace that cannot happen cancels nothing, and every question comes
 * before anything is stored. The caller opens the canvas it answers.
 */
export async function importCanvas(
  files: readonly File[],
  deps: ImportCanvasDeps
): Promise<CanvasImportOutcome> {
  const { storage, ask } = deps;
  // Asked together, as the loaders ask them: the two share one wait.
  const [currency, listed] = await Promise.all([
    storage.sync.whenListCurrent(),
    storage.canvases.list(),
  ]);
  if (currency !== "current") {
    return stopped("not-current");
  }
  if (listed.kind === "unreadable") {
    throw new CanvasListUnreadableError(listed.reason);
  }
  const list = listed.kind === "present" ? listed.value : [];

  const read = await readCanvasImport(files);
  if (read.kind === "refused") {
    if (read.reason === "no-manifest") {
      return stopped("no-manifest");
    }
    console.warn("muse: the export could not be read:", read.detail);
    return stopped("unreadable-export");
  }
  const name = read.name ?? IMPORTED_CANVAS_NAME;
  const recovering = deps.recoveryCanvasId !== undefined;
  if (recovering && read.canvasId !== deps.recoveryCanvasId) {
    return stopped("recovery-export");
  }

  // React Flow falls back to a blank card for an unknown renderer. Check
  // both identifiers before offering to overwrite an existing canvas.
  for (const { type, data } of read.snapshot.nodes) {
    // Adoption migrates legacy generators before the editor opens them.
    if (data.kind === "llm" && (type === "llm" || type === undefined)) {
      continue;
    }
    for (const nodeKind of [type, data.kind]) {
      if (
        typeof nodeKind === "string" &&
        !deps.registry.definitions.has(nodeKind) &&
        !deps.registry.retiredNodeKinds?.has(nodeKind)
      ) {
        return { kind: "stopped", reason: "unsupported-node", nodeKind };
      }
    }
    if (
      typeof type !== "string" ||
      (data.kind !== undefined && data.kind !== type)
    ) {
      return stopped("unreadable-export");
    }
  }

  let choice: ImportIdChoice;
  try {
    choice = deps.forcePrivateCopy
      ? { kind: "copy", canvasId: deps.newCanvasId(), deleted: false }
      : await chooseImportId({
          storage,
          canvasId: read.canvasId,
          listed: list.some(({ id }) => id === read.canvasId),
          replaceOrCopy: (offer) =>
            ask.replaceOrCopy(
              recovering && offer.replace ? { ...offer, recovery: true } : offer
            ),
          newCanvasId: deps.newCanvasId,
        });
  } catch (error) {
    // Its Replace's refusals, asked while a sign-out keeps the tab inert.
    if (error instanceof TabInertError) {
      return stopped("signing-out");
    }
    throw error;
  }
  if (choice.kind === "stopped") {
    return stopped(choice.reason);
  }
  if (choice.kind === "dropped") {
    return { kind: "dropped" };
  }
  if (recovering && choice.kind === "keep") {
    return stopped("recovery-export");
  }

  const { models, defaultHost } = await deps.catalog();
  const prepare = (canvasId: string): Promise<PreparedCanvas> =>
    prepareCanvasForAdoption(read.snapshot, read.records, {
      registry: deps.registry,
      models,
      defaultHost,
      deviceId: storage.deviceId(),
      ledgers: "strip",
      canvasId,
      sourceCanvasId: read.canvasId,
      now: deps.now(),
    });
  let canvasId = choice.kind === "copy" ? choice.canvasId : read.canvasId;
  let prepared = await prepare(canvasId);
  if (
    recovering &&
    choice.kind === "replace" &&
    prepared.unreadable.length > 0
  ) {
    return stopped("recovery-export");
  }
  if (
    prepared.unreadable.length > 0 &&
    !(await ask.withoutUnreadable({
      name,
      unreadable: prepared.unreadable.length,
    }))
  ) {
    return { kind: "dropped" };
  }

  const jobIds =
    choice.kind === "replace" ? await jobsOf(storage, canvasId) : [];
  if (jobIds.length > 0 && !(await ask.stopRuns())) {
    return { kind: "dropped" };
  }

  const missing = [
    ...read.missing,
    ...(await putFiles(storage, read.files, deps.onStoredAsset)),
  ];

  let afterReplace: (() => void) | undefined;
  if (choice.kind === "replace") {
    const readiness = await readyToReplace(storage, canvasId, jobIds, deps);
    if (readiness.kind === "stopped") {
      return stopped(readiness.reason);
    }
    if (readiness.kind === "dropped") {
      return { kind: "dropped" };
    }
    afterReplace = () => {
      for (const jobId of readiness.jobIds) {
        deps.cancelJob(jobId).catch((error: unknown) => {
          console.warn(
            "muse: a replaced canvas's job could not be canceled",
            jobId,
            error
          );
        });
      }
    };
  }

  let as: "id" | "copy" | "deleted" =
    choice.kind === "copy" ? (choice.deleted ? "deleted" : "copy") : "id";
  const adopt = (mode: "new" | "replace") =>
    storage.canvases.adopt({
      canvasId,
      name,
      createdAt: deps.now(),
      snapshot: prepared.snapshot,
      histories: prepared.histories,
      mode,
      afterReplace: mode === "replace" ? afterReplace : undefined,
      replacementRecovery: mode === "replace" && recovering,
      replacementSource:
        mode === "replace"
          ? sharedCanvasRevision([read.canvasId, read.snapshot, read.records])
          : undefined,
    });
  try {
    try {
      await adopt(choice.kind === "replace" ? "replace" : "new");
    } catch (error) {
      if (
        choice.kind === "replace" &&
        error instanceof CanvasReplaceRefusedError &&
        (error.refusal === "shared" ||
          error.refusal === "baseline-mismatch" ||
          error.refusal === "replacement-pending")
      ) {
        const alternate = await ask.replaceOrCopy({
          replace: false,
          why: error.refusal,
        });
        if (alternate !== "copy") {
          return { kind: "dropped" };
        }
        canvasId = deps.newCanvasId();
        prepared = await prepare(canvasId);
        as = "copy";
        await adopt("new");
        return { kind: "imported", canvasId, name, as, missing };
      }
      if (!(choice.kind === "keep" && error instanceof CanvasDeletedError)) {
        throw error;
      }
      // Deleted on this device before the server heard of it: a copy.
      canvasId = deps.newCanvasId();
      prepared = await prepare(canvasId);
      as = "deleted";
      await adopt("new");
    }
  } catch (error) {
    const stop = stopOfAdoption(error);
    if (stop === null) {
      throw error;
    }
    return stopped(stop);
  }
  return { kind: "imported", canvasId, name, as, missing };
}
