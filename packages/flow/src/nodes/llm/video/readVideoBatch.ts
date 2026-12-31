import { isCameraTrajectory } from "@splayflo/models";
import { isClientJobId } from "@splayflo/wire";
import { isPersistedOperationSubmit } from "@/nodes/llm/inputRouting/isPersistedOperationSubmit";
import type { PersistedOperationSubmit } from "@/nodes/llm/inputRouting/types";
import { isRecord } from "@/utils/isRecord";
import { normalizeJobBatch } from "./normalizeJobBatch";
import type { PersistedVideoBatch, PersistedVideoSubmitInput } from "./types";

function isString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

function isMediaRef(
  value: unknown
): value is NonNullable<PersistedVideoSubmitInput["source"]> {
  if (!isRecord(value)) {
    return false;
  }
  if (
    typeof value.kind !== "string" ||
    typeof value.assetId !== "string" ||
    typeof value.mime !== "string" ||
    typeof value.size !== "number" ||
    typeof value.name !== "string"
  ) {
    return false;
  }
  if (value.kind === "image") {
    return typeof value.width === "number" && typeof value.height === "number";
  }
  if (value.kind === "video") {
    return (
      typeof value.width === "number" &&
      typeof value.height === "number" &&
      typeof value.durationMs === "number"
    );
  }
  return false;
}

function isPersistedVideoSubmitInput(
  value: unknown
): value is PersistedVideoSubmitInput | PersistedOperationSubmit {
  if (isPersistedOperationSubmit(value)) {
    return value.manifest.outputModality === "video";
  }
  if (!isRecord(value)) {
    return false;
  }
  if (!isString(value.model) || typeof value.prompt !== "string") {
    return false;
  }
  if (value.source !== undefined && !isMediaRef(value.source)) {
    return false;
  }
  if (value.settings !== undefined && !isRecord(value.settings)) {
    return false;
  }
  if (
    value.cameraTrajectory !== undefined &&
    !isCameraTrajectory(value.cameraTrajectory)
  ) {
    return false;
  }
  if (value.mock !== undefined && typeof value.mock !== "boolean") {
    return false;
  }
  return true;
}

function migrateLegacyIds(jobIds: readonly string[]): PersistedVideoBatch {
  const batchId = crypto.randomUUID();
  const total = jobIds.length;
  return {
    batchId,
    total,
    finalized: false,
    entries: jobIds.map((jobId, launchIndex) => ({
      state: "pending" as const,
      execution: {
        kind: "resume" as const,
        jobId,
        context: { batchId, launchIndex, total },
      },
    })),
  };
}

/** Reads and normalizes the persisted video ledger from node data. */
export function readVideoBatch(data: unknown): PersistedVideoBatch | null {
  if (!isRecord(data)) {
    return null;
  }

  if (data.videoBatch !== undefined) {
    return normalizeJobBatch(data.videoBatch, isPersistedVideoSubmitInput);
  }

  if (Array.isArray(data.jobIds)) {
    const jobIds = data.jobIds.filter(isString);
    if (jobIds.length === 0) {
      return null;
    }
    return migrateLegacyIds(jobIds);
  }

  if (isString(data.jobId)) {
    return migrateLegacyIds([data.jobId]);
  }

  return null;
}

export { isClientJobId };
