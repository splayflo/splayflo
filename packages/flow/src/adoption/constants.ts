/**
 * The node data keys `ledgers: "strip"` deletes (sync spec §7): the job
 * ledgers (`imageBatch`, `videoBatch`, `modelBatch`, and the legacy `jobId`, `jobIds`),
 * `runId` and `dropActive`. An import's jobs belong to the device they ran on.
 * And `page`: an imported canvas starts unpublished, since its pages belong
 * to the canvas it was exported from.
 */
export const STRIPPED_DATA_KEYS: ReadonlySet<string> = new Set([
  "generation",
  "sceneRun",
  "imageBatch",
  "videoBatch",
  "modelBatch",
  "audioBatch",
  "jobId",
  "jobIds",
  "runId",
  "dropActive",
  "page",
]);
