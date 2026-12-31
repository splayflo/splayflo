import {
  GENERATION_MAX_CHILDREN,
  GENERATION_MAX_SEQUENCE_CHILDREN,
  type GenerationKind,
  isClientAudioJobId,
  isClientImageJobId,
  isClientModelJobId,
  isClientVideoJobId,
  isGenerationUuid,
  isOpaqueLegacyVideoId,
  isPortableGenerationDraft,
} from "@splayflo/wire";
import { isRecord } from "@/types/typeguards/isRecord";
import type { GenerationRecord } from "./types";

type LegacyKind = Exclude<GenerationKind, "text">;
type LedgerKey = "imageBatch" | "videoBatch" | "audioBatch" | "modelBatch";
const observingIssues = [
  "submission_unknown",
  "result_unknown",
  "artifact_missing",
  "artifact_blocked",
  "result_invalid",
  "store_inconsistent",
  "fencing_missing",
] as const;
type LegacyRun = {
  runId: string;
  operation: "submit" | "resume" | "cancel" | "settled" | "unknown";
  settledOutcome: "ok" | "failed" | "aborted" | null;
  observingIssue: (typeof observingIssues)[number] | null;
  startedAt: number | null;
  gen: GenerationRecord | null;
  input: GenerationRecord | null;
};

export type LegacyGeneration = {
  batchId: string | null;
  runs: LegacyRun[];
};

const ledgerKey: Record<LegacyKind, LedgerKey> = {
  image: "imageBatch",
  video: "videoBatch",
  audio: "audioBatch",
  model: "modelBatch",
};
const currentId = {
  image: isClientImageJobId,
  video: isClientVideoJobId,
  audio: isClientAudioJobId,
  model: isClientModelJobId,
};

/** Opaque video ids predate the client prefixes. Preserve them for owned reads. */
function isRunId(value: unknown, kind: LegacyKind): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= 512 &&
    (currentId[kind](value) ||
      (kind === "video" && isOpaqueLegacyVideoId(value)))
  );
}

function entryRunId(value: unknown): unknown {
  if (!isRecord(value)) {
    return undefined;
  }
  return (
    (isRecord(value.execution) ? value.execution.jobId : undefined) ??
    value.jobId
  );
}

/** Only a run with committed observation ownership can leave its old ledger. */
export function retireLegacyGeneration(
  data: GenerationRecord,
  kind: LegacyKind,
  retired: ReadonlySet<string>
): Partial<Record<LedgerKey | "jobId" | "jobIds", unknown>> {
  if (retired.size === 0) {
    return {};
  }
  const fields: ReturnType<typeof retireLegacyGeneration> = {};
  const includes = (id: unknown) => typeof id === "string" && retired.has(id);
  const key = ledgerKey[kind];
  const ledger = data[key];
  if (isRecord(ledger) && Array.isArray(ledger.entries)) {
    const entries: readonly unknown[] = ledger.entries;
    const kept = entries.filter((entry) => !includes(entryRunId(entry)));
    if (kept.length !== entries.length) {
      fields[key] =
        kept.length === 0 ? undefined : { ...ledger, entries: kept };
    }
  }
  if (kind === "video") {
    if (Array.isArray(data.jobIds)) {
      const ids: readonly unknown[] = data.jobIds;
      const kept = ids.filter((id) => !includes(id));
      if (kept.length !== ids.length) {
        fields.jobIds = kept.length === 0 ? undefined : kept;
      }
    }
    if (includes(data.jobId)) {
      fields.jobId = undefined;
    }
  }
  return fields;
}

/** Preserve what the ledger says, including original submit vs. resume. No
 * data read here is authority to make a provider request. */
export function readLegacyGeneration(
  data: GenerationRecord,
  kind: LegacyKind
): LegacyGeneration | null {
  const ledger = data[ledgerKey[kind]];
  const batchId =
    isRecord(ledger) && isGenerationUuid(ledger.batchId)
      ? ledger.batchId
      : null;
  const entries: readonly unknown[] =
    isRecord(ledger) && Array.isArray(ledger.entries)
      ? ledger.entries
      : kind === "video" && ledger === undefined
        ? (Array.isArray(data.jobIds) ? data.jobIds : [data.jobId]).map(
            (jobId: unknown) => ({ execution: { kind: "resume", jobId } })
          )
        : [];
  const runs = new Map<string, LegacyRun>();
  const limit =
    kind === "image" || kind === "video"
      ? GENERATION_MAX_SEQUENCE_CHILDREN
      : GENERATION_MAX_CHILDREN;
  for (const value of entries) {
    if (!isRecord(value)) {
      continue;
    }
    const execution = isRecord(value.execution) ? value.execution : value;
    const runId = entryRunId(value);
    if (!isRunId(runId, kind) || runs.has(runId)) {
      continue;
    }
    const intent = execution.kind;
    const operation =
      intent === "submit" || intent === "resume" || intent === "cancel"
        ? intent
        : value.state === "settled"
          ? "settled"
          : "unknown";
    const context = execution.context ?? value.context;
    const gen = isRecord(context) ? context.gen : null;
    const startedAt = isRecord(context) ? context.startedAt : null;
    const outcome = value.outcome;
    runs.set(runId, {
      runId,
      operation,
      settledOutcome:
        operation === "settled" &&
        (outcome === "ok" || outcome === "failed" || outcome === "aborted")
          ? outcome
          : null,
      observingIssue:
        value.state === "observing" &&
        (operation === "resume" || operation === "cancel")
          ? (observingIssues.find((issue) => issue === value.issue) ?? null)
          : null,
      startedAt:
        typeof startedAt === "number" &&
        Number.isSafeInteger(startedAt) &&
        startedAt >= 0 &&
        startedAt <= 8.64e15
          ? startedAt
          : null,
      gen: isRecord(gen) && isPortableGenerationDraft(gen) ? gen : null,
      input: isRecord(execution.input) ? execution.input : null,
    });
    if (runs.size === limit) {
      break;
    }
  }
  return runs.size === 0 ? null : { batchId, runs: [...runs.values()] };
}
