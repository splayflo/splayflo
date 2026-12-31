import {
  CanvasDeletedError,
  type LegacyCanvas,
  type PreparedCanvas,
  prepareCanvasForAdoption,
  TabInertError,
} from "@splayflo/flow";
import { LEGACY_MOVE_LOCK } from "./constants";
import type {
  LegacyMoveSummary,
  LegacyMoveTarget,
  MoveLegacyCanvasesDeps,
} from "./types";

/** What one move keeps across its canvases. */
type MoveRun = {
  /** The ids the account lists now. */
  listedIds: () => Promise<Set<string>>;
  /** Set when an adoption was refused because a sign-out is under way. */
  signingOut: boolean;
};

/**
 * The account's ids for one move: its first read waits for the list as
 * `list()` does (at most `SYNC_OPEN_WAIT_MS`), and every later one reads
 * the list as it then stands (`rebuildList()`, which waits for nothing), so
 * a move before the stream opens waits once, not once per canvas.
 */
function accountListReader(
  storage: LegacyMoveTarget
): () => Promise<Set<string>> {
  let waited = false;
  return async () => {
    if (waited) {
      return new Set(
        (await storage.canvases.rebuildList()).map(({ id }) => id)
      );
    }
    waited = true;
    const listed = await storage.canvases.list();
    return new Set(
      listed.kind === "present" ? listed.value.map(({ id }) => id) : []
    );
  };
}

/**
 * Whether the legacy id is taken in the account (sync spec §12, the
 * question's step 3): the account lists it, or the server holds or deleted a
 * canvas under it (another device's, such as a reel's fixed id). A server
 * that cannot be asked (offline) leaves the list alone to decide.
 */
async function idTaken(
  storage: LegacyMoveTarget,
  run: MoveRun,
  canvasId: string
): Promise<boolean> {
  if ((await run.listedIds()).has(canvasId)) {
    return true;
  }
  try {
    return (await storage.sync.probeCanvas(canvasId)) !== "absent";
  } catch {
    return false;
  }
}

/**
 * The move's `receive` for one canvas (the question's step 3): a canvas
 * already in this device's `meta.moved` is a move that stopped half-way
 * and answers `moved` at once; otherwise, once the catalog has loaded, the
 * canvas is prepared under its id (a new one when the id is taken), asked
 * about when a history cannot be read (a no answers `declined`), and
 * adopted as `new` with its legacy name and `createdAt`. An adoption the
 * device's `deleted` store refuses (offline, the list alone decided) takes
 * a new id. One refused because the tab is inert under a sign-out marks the
 * run. Anything that throws answers `failed` through `moveOut`, which then
 * deletes nothing.
 */
async function receiveCanvas(
  deps: MoveLegacyCanvasesDeps,
  run: MoveRun,
  canvas: LegacyCanvas
): Promise<"moved" | "declined"> {
  const { storage } = deps;
  if (await storage.canvases.wasMoved(canvas.canvasId)) {
    return "moved";
  }
  const { models, defaultHost } = await deps.catalog();
  const prepare = (canvasId: string) =>
    prepareCanvasForAdoption(canvas.snapshot, canvas.records, {
      registry: deps.registry,
      models,
      defaultHost,
      deviceId: storage.deviceId(),
      ledgers: "own",
      canvasId,
      sourceCanvasId: canvas.canvasId,
      now: deps.now(),
    });
  const adopt = async (canvasId: string, prepared: PreparedCanvas) => {
    try {
      await storage.canvases.adopt({
        canvasId,
        name: canvas.name,
        createdAt: canvas.createdAt,
        snapshot: prepared.snapshot,
        histories: prepared.histories,
        mode: "new",
        movedFrom: canvas.canvasId,
      });
    } catch (error) {
      if (error instanceof TabInertError) {
        run.signingOut = true;
      }
      throw error;
    }
  };

  const canvasId = (await idTaken(storage, run, canvas.canvasId))
    ? crypto.randomUUID()
    : canvas.canvasId;
  const prepared = await prepare(canvasId);
  if (
    prepared.unreadable.length > 0 &&
    !(await deps.confirmUnreadable({
      name: canvas.name,
      unreadable: prepared.unreadable.length,
    }))
  ) {
    return "declined";
  }
  try {
    await adopt(canvasId, prepared);
  } catch (error) {
    if (!(error instanceof CanvasDeletedError)) {
      throw error;
    }
    // The records carry the id they are adopted under: prepare them again.
    const newId = crypto.randomUUID();
    await adopt(newId, await prepare(newId));
  }
  return "moved";
}

/**
 * Moves every canvas this browser kept before sync into the person's
 * account (sync spec §12, the question), one at a time through
 * `legacy.moveOut`, which deletes a legacy copy only when it answered
 * `moved`. It runs under the Web Lock `flow:legacy-move` and reads the
 * legacy list inside it, so a second tab's move waits and finds nothing
 * left; without Web Locks it runs as it is. `onProgress` names each canvas
 * before it is moved. Every canvas skipped (open in an old tab, unreadable,
 * declined or failed) is named in the answer and recorded in the person's
 * `legacySkipped`, so the question does not come back for it. A canvas the
 * tab refuses to adopt because a sign-out is under way is no skip: the move
 * stops there, and that canvas and every one after it stay here unrecorded,
 * so the question comes back for them. The files of the moved canvases are
 * offered by the synced kind's own pass after each adoption (§11).
 */
export async function moveLegacyCanvases(
  deps: MoveLegacyCanvasesDeps
): Promise<LegacyMoveSummary> {
  const { legacy, storage, locks } = deps;
  const move = async (): Promise<LegacyMoveSummary> => {
    const listed = await legacy.canvases.list();
    const canvases = listed.kind === "present" ? listed.value : [];
    const run: MoveRun = {
      listedIds: accountListReader(storage),
      signingOut: false,
    };
    const summary: LegacyMoveSummary = {
      moved: 0,
      skipped: [],
      signingOut: false,
    };
    for (const [index, { id, name }] of canvases.entries()) {
      deps.onProgress({ index: index + 1, total: canvases.length, name });
      const result = await legacy.legacy.moveOut(id, (canvas) =>
        receiveCanvas(deps, run, canvas)
      );
      if (result.moved) {
        summary.moved += 1;
      } else if (run.signingOut) {
        summary.signingOut = true;
        break;
      } else {
        summary.skipped.push({ canvasId: id, name });
      }
    }
    if (summary.skipped.length > 0) {
      try {
        await storage.account.addLegacySkipped(
          summary.skipped.map(({ canvasId }) => canvasId)
        );
      } catch (error) {
        // The canvases stay here either way; unrecorded, the question asks
        // about them again at the next page load.
        console.warn(
          "muse: the canvases the move left could not be recorded",
          error
        );
      }
    }
    return summary;
  };
  return locks === null
    ? await move()
    : await locks.request(LEGACY_MOVE_LOCK, {}, move);
}
