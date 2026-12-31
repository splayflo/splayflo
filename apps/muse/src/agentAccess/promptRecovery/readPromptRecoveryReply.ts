import { isNativePromptSnapshot } from "@splayflo/sync";
import type {
  CurrentSharedPrompt,
  PromptMutation,
} from "./promptRecoveryTypes";

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function revision(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{43}$/u.test(value);
}

function mutation(value: unknown): value is PromptMutation {
  return (
    record(value) &&
    revision(value.beforeRevision) &&
    revision(value.afterRevision) &&
    typeof value.before === "string" &&
    typeof value.after === "string" &&
    typeof value.recordedAt === "number" &&
    Number.isSafeInteger(value.recordedAt)
  );
}

export function readPromptChanges(value: unknown): CurrentSharedPrompt | null {
  if (
    !record(value) ||
    value.kind !== "current" ||
    typeof value.canRecover !== "boolean" ||
    !revision(value.currentRevision) ||
    !isNativePromptSnapshot(value.snapshot) ||
    !Array.isArray(value.changes) ||
    !value.changes.every(mutation) ||
    typeof value.sharingRevision !== "number" ||
    !Number.isSafeInteger(value.sharingRevision)
  ) {
    return null;
  }
  return {
    canRecover: value.canRecover,
    currentRevision: value.currentRevision,
    sharingRevision: value.sharingRevision,
    snapshot: value.snapshot,
    changes: value.changes,
  };
}

export function readPromptResolution(
  value: unknown
): { currentRevision: string } | null {
  return record(value) &&
    value.kind === "resolved" &&
    revision(value.currentRevision)
    ? { currentRevision: value.currentRevision }
    : null;
}
