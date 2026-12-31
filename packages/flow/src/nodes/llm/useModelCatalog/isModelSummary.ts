import {
  isHostId,
  type ModelCapabilities,
  type ModelSummary,
} from "@splayflo/models";
import { isOperationSummary } from "@splayflo/models/contracts/validation/isOperationSummary";
import { isRoutingModel } from "@splayflo/models/contracts/validation/isRoutingModel";
import { operationSummariesMatch } from "@splayflo/models/contracts/validation/operationSummariesMatch";
import { isRecord } from "@/utils/isRecord";

function isModelCapabilities(value: unknown): value is ModelCapabilities {
  if (!isRecord(value)) {
    return false;
  }
  return (
    (value.path === "chat" ||
      value.path === "image" ||
      value.path === "video" ||
      value.path === "audio" ||
      value.path === "model") &&
    typeof value.acceptsImageInput === "boolean" &&
    typeof value.supportsMask === "boolean" &&
    Array.isArray(value.settings) &&
    value.settings.every((entry) => typeof entry === "string") &&
    typeof value.imageInputSource === "string" &&
    typeof value.settingsSource === "string"
  );
}

/** Summaries need a projection to describe, and must agree with it exactly. */
function hasValidOperationSummaries(entry: Record<string, unknown>): boolean {
  const summaries = entry.operationSummaries;
  if (summaries === undefined) {
    return true;
  }
  const projection = entry.operationProjection;
  return (
    Array.isArray(summaries) &&
    summaries.every(isOperationSummary) &&
    isRoutingModel(projection) &&
    operationSummariesMatch(summaries, projection)
  );
}

export function isModelSummary(value: unknown): value is ModelSummary {
  if (!isRecord(value)) {
    return false;
  }
  const entry = value;
  return (
    typeof entry.id === "string" &&
    typeof entry.name === "string" &&
    typeof entry.provider === "string" &&
    typeof entry.host === "string" &&
    isHostId(entry.host) &&
    (entry.outputModality === "text" ||
      entry.outputModality === "image" ||
      entry.outputModality === "video" ||
      entry.outputModality === "model" ||
      entry.outputModality === "audio") &&
    Array.isArray(entry.inputModalities) &&
    entry.inputModalities.every((modality) => typeof modality === "string") &&
    typeof entry.contextLength === "number" &&
    Number.isFinite(entry.contextLength) &&
    typeof entry.promptPrice === "number" &&
    Number.isFinite(entry.promptPrice) &&
    typeof entry.completionPrice === "number" &&
    Number.isFinite(entry.completionPrice) &&
    typeof entry.imagePrice === "number" &&
    Number.isFinite(entry.imagePrice) &&
    typeof entry.createdAt === "number" &&
    Number.isFinite(entry.createdAt) &&
    typeof entry.supportsReasoning === "boolean" &&
    isModelCapabilities(entry.capabilities) &&
    (entry.operationProjection === undefined ||
      (isRoutingModel(entry.operationProjection) &&
        entry.operationProjection.modelRef === entry.id)) &&
    hasValidOperationSummaries(entry)
  );
}
