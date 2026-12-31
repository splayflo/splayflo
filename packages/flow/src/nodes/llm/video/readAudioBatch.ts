import { isPersistedOperationSubmit } from "@/nodes/llm/inputRouting/isPersistedOperationSubmit";
import type { PersistedOperationSubmit } from "@/nodes/llm/inputRouting/types";
import { isRecord } from "@/utils/isRecord";
import { normalizeJobBatch } from "./normalizeJobBatch";
import type { PersistedVideoBatch } from "./types";

function isPersistedAudioSubmitInput(
  value: unknown
): value is PersistedOperationSubmit {
  return (
    isPersistedOperationSubmit(value) &&
    value.manifest.outputModality === "audio"
  );
}

/**
 * Reads and normalizes the persisted audio ledger (`data.audioBatch`). An
 * audio run has only the contract (v2) submit, so a frozen input that is not an
 * audio manifest takes the cancel path, keeping the job id: an earlier attempt
 * may have reached the server. An audio run never had the legacy `jobId` /
 * `jobIds` fields, so nothing here migrates them.
 */
export function readAudioBatch(data: unknown): PersistedVideoBatch | null {
  if (!isRecord(data) || data.audioBatch === undefined) {
    return null;
  }
  return normalizeJobBatch(data.audioBatch, isPersistedAudioSubmitInput);
}
