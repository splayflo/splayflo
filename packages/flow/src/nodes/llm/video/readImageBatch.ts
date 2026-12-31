import { isMediaRef } from "@/assets/isMediaRef";
import type { MediaRef } from "@/assets/types";
import { isPersistedOperationSubmit } from "@/nodes/llm/inputRouting/isPersistedOperationSubmit";
import type { PersistedOperationSubmit } from "@/nodes/llm/inputRouting/types";
import { isRecord } from "@/utils/isRecord";
import { normalizeJobBatch } from "./normalizeJobBatch";
import type { PersistedImageBatch, PersistedImageSubmitInput } from "./types";

function isImageSource(value: unknown): value is MediaRef {
  return isMediaRef(value) && value.kind === "image";
}

function isPersistedImageSubmitInput(
  value: unknown
): value is PersistedImageSubmitInput | PersistedOperationSubmit {
  if (isRecord(value) && value.version === 2) {
    return isPersistedOperationSubmit(value);
  }
  return (
    isRecord(value) &&
    typeof value.model === "string" &&
    value.model.length > 0 &&
    typeof value.prompt === "string" &&
    Array.isArray(value.sources) &&
    value.sources.every(isImageSource) &&
    (value.settings === undefined || isRecord(value.settings)) &&
    (value.mock === undefined || typeof value.mock === "boolean")
  );
}

/**
 * Reads and normalizes the persisted image ledger (`data.imageBatch`). Every
 * frozen source must still be an image reference; a submit that fails takes
 * the cancel path, since an earlier attempt may have reached the server.
 * Image runs never had the legacy `jobId` / `jobIds` fields, so nothing here
 * migrates them.
 */
export function readImageBatch(
  data: Record<string, unknown>
): PersistedImageBatch | null {
  if (data.imageBatch === undefined) {
    return null;
  }
  return normalizeJobBatch(data.imageBatch, isPersistedImageSubmitInput);
}
