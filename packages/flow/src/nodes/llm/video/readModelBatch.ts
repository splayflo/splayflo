import { isPersistedOperationSubmit } from "@/nodes/llm/inputRouting/isPersistedOperationSubmit";
import type { PersistedOperationSubmit } from "@/nodes/llm/inputRouting/types";
import { isRecord } from "@/utils/isRecord";
import { normalizeJobBatch } from "./normalizeJobBatch";
import type { PersistedVideoBatch } from "./types";

function isPersistedModelSubmitInput(
  value: unknown
): value is PersistedOperationSubmit {
  return (
    isPersistedOperationSubmit(value) &&
    value.manifest.outputModality === "model"
  );
}

/**
 * Reads and normalizes the persisted 3D model ledger (`data.modelBatch`). A
 * model run has only the contract (v2) submit, so a frozen input that is not a
 * model manifest takes the cancel path, keeping the job id: an earlier attempt
 * may have reached the server. A model run never had the legacy `jobId` /
 * `jobIds` fields, so nothing here migrates them.
 */
export function readModelBatch(data: unknown): PersistedVideoBatch | null {
  if (!isRecord(data) || data.modelBatch === undefined) {
    return null;
  }
  return normalizeJobBatch(data.modelBatch, isPersistedModelSubmitInput);
}
