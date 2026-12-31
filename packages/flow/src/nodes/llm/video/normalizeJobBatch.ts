import { isGenerationDraft } from "@/llmHistory/isGenerationDraft";
import { isRecord } from "@/utils/isRecord";
import type {
  JobExecutionTarget,
  PersistedJobBatch,
  PersistedJobEntry,
  PersistedVideoContext,
  VideoObservingIssue,
} from "./types";

function isString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

function isPersistedVideoContext(
  value: unknown
): value is PersistedVideoContext {
  return (
    isRecord(value) &&
    isString(value.batchId) &&
    typeof value.launchIndex === "number" &&
    Number.isInteger(value.launchIndex) &&
    value.launchIndex >= 0 &&
    typeof value.total === "number" &&
    Number.isInteger(value.total) &&
    value.total > 0 &&
    (value.verifyAccepted === undefined || value.verifyAccepted === true) &&
    (value.gen === undefined || isGenerationDraft(value.gen)) &&
    (value.timeZone === undefined || isString(value.timeZone)) &&
    (value.startedAt === undefined ||
      (typeof value.startedAt === "number" &&
        Number.isFinite(value.startedAt) &&
        value.startedAt >= 0))
  );
}

function repairContext(
  batchId: string,
  launchIndex: number,
  total: number,
  raw: unknown
): PersistedVideoContext {
  if (isPersistedVideoContext(raw)) {
    return raw;
  }
  return { batchId, launchIndex, total };
}

function parseExecutionKind(
  value: unknown
): "submit" | "resume" | "cancel" | null {
  if (!isRecord(value)) {
    return null;
  }
  if (
    value.kind === "submit" ||
    value.kind === "resume" ||
    value.kind === "cancel"
  ) {
    return value.kind;
  }
  return null;
}

function normalizePendingExecution<TInput>(
  raw: unknown,
  batchId: string,
  launchIndex: number,
  total: number,
  isInput: (value: unknown) => value is TInput
): JobExecutionTarget<TInput> | null {
  if (!isRecord(raw)) {
    return null;
  }
  const jobId = isString(raw.jobId) ? raw.jobId : null;
  if (jobId === null) {
    return null;
  }
  const context = repairContext(batchId, launchIndex, total, raw.context);
  const kind = parseExecutionKind(raw);

  if (kind === "cancel" || kind === "resume") {
    return { kind, jobId, context };
  }

  if (kind === "submit") {
    const input = raw.input;
    if (isInput(input)) {
      return { kind: "submit", jobId, input, context };
    }
    return { kind: "cancel", jobId, context };
  }

  if (kind === null && jobId !== null) {
    return { kind: "resume", jobId, context };
  }

  return null;
}

function normalizeObservingExecution<TInput>(
  raw: unknown,
  batchId: string,
  launchIndex: number,
  total: number,
  isInput: (value: unknown) => value is TInput
): Extract<JobExecutionTarget<TInput>, { kind: "resume" | "cancel" }> | null {
  const execution = normalizePendingExecution(
    raw,
    batchId,
    launchIndex,
    total,
    isInput
  );
  if (execution?.kind === "resume" || execution?.kind === "cancel") {
    return execution;
  }
  return null;
}

function isObservingIssue(value: unknown): value is VideoObservingIssue {
  return (
    value === "submission_unknown" ||
    value === "result_unknown" ||
    value === "store_inconsistent" ||
    value === "artifact_missing" ||
    value === "artifact_blocked" ||
    value === "result_invalid" ||
    value === "fencing_missing"
  );
}

function normalizeEntry<TInput>(
  raw: unknown,
  batchId: string,
  launchIndex: number,
  total: number,
  isInput: (value: unknown) => value is TInput
): PersistedJobEntry<TInput> | null {
  if (!isRecord(raw)) {
    return null;
  }

  if (raw.state === "settled") {
    if (
      isString(raw.jobId) &&
      isPersistedVideoContext(raw.context) &&
      (raw.outcome === "ok" ||
        raw.outcome === "failed" ||
        raw.outcome === "aborted")
    ) {
      return {
        state: "settled",
        jobId: raw.jobId,
        context: raw.context,
        outcome: raw.outcome,
        ...(isString(raw.error) ? { error: raw.error } : {}),
      };
    }
    const jobId = isString(raw.jobId) ? raw.jobId : null;
    if (jobId !== null) {
      return {
        state: "pending",
        execution: {
          kind: "resume",
          jobId,
          context: repairContext(batchId, launchIndex, total, raw.context),
        },
      };
    }
    return null;
  }

  if (raw.state === "observing") {
    const execution = normalizeObservingExecution(
      raw.execution,
      batchId,
      launchIndex,
      total,
      isInput
    );
    if (execution !== null && isObservingIssue(raw.issue)) {
      return { state: "observing", execution, issue: raw.issue };
    }
    const jobId =
      isRecord(raw.execution) && isString(raw.execution.jobId)
        ? raw.execution.jobId
        : null;
    if (jobId !== null) {
      return {
        state: "pending",
        execution: {
          kind: "resume",
          jobId,
          context: repairContext(batchId, launchIndex, total, raw.context),
        },
      };
    }
    return null;
  }

  if (raw.state === "pending" || raw.execution !== undefined) {
    const execution = normalizePendingExecution(
      raw.execution ?? raw,
      batchId,
      launchIndex,
      total,
      isInput
    );
    if (execution !== null) {
      return { state: "pending", execution };
    }
    const jobId =
      isString(raw.jobId) ||
      (isRecord(raw.execution) && isString(raw.execution.jobId))
        ? isString(raw.jobId)
          ? raw.jobId
          : isRecord(raw.execution) && isString(raw.execution.jobId)
            ? raw.execution.jobId
            : null
        : null;
    if (jobId !== null) {
      return {
        state: "pending",
        execution: {
          kind: "resume",
          jobId,
          context: repairContext(batchId, launchIndex, total, raw.context),
        },
      };
    }
  }

  return null;
}

/**
 * Validates one persisted job ledger with type guards, for either kind. It
 * never drops an addressable job id: a recognizable `submit` keeps PUT only
 * when `isInput` accepts its frozen input, and otherwise becomes a `cancel`
 * that takes the fence path; only an entry whose operation is unknowable
 * degrades to `resume`. A string `deviceId` and a finite number `drivenAt`
 * are kept (sync spec §10); any other value of either is dropped.
 */
export function normalizeJobBatch<TInput>(
  raw: unknown,
  isInput: (value: unknown) => value is TInput
): PersistedJobBatch<TInput> | null {
  if (!isRecord(raw)) {
    return null;
  }
  if (!isString(raw.batchId)) {
    return null;
  }
  if (
    typeof raw.total !== "number" ||
    !Number.isInteger(raw.total) ||
    raw.total <= 0
  ) {
    return null;
  }
  if (typeof raw.finalized !== "boolean") {
    return null;
  }
  if (!Array.isArray(raw.entries)) {
    return null;
  }

  const batchId = raw.batchId;
  const total = raw.total;
  const entries: PersistedJobEntry<TInput>[] = [];

  for (let index = 0; index < raw.entries.length; index += 1) {
    const entry = normalizeEntry(
      raw.entries[index],
      batchId,
      index,
      total,
      isInput
    );
    if (entry !== null) {
      entries.push(entry);
    } else if (isRecord(raw.entries[index])) {
      const candidate = raw.entries[index];
      const jobId =
        isString(candidate.jobId) ||
        (isRecord(candidate.execution) && isString(candidate.execution.jobId))
          ? isString(candidate.jobId)
            ? candidate.jobId
            : isRecord(candidate.execution) &&
                isString(candidate.execution.jobId)
              ? candidate.execution.jobId
              : null
          : null;
      if (jobId !== null) {
        entries.push({
          state: "pending",
          execution: {
            kind: "resume",
            jobId,
            context: { batchId, launchIndex: index, total },
          },
        });
      }
    }
  }

  if (entries.length === 0) {
    return null;
  }

  return {
    batchId,
    total,
    finalized: raw.finalized,
    entries,
    ...(typeof raw.deviceId === "string" ? { deviceId: raw.deviceId } : {}),
    ...(typeof raw.drivenAt === "number" && Number.isFinite(raw.drivenAt)
      ? { drivenAt: raw.drivenAt }
      : {}),
  };
}
