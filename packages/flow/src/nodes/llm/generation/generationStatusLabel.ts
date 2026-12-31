import {
  type GenerationDiagnostic,
  generationDiagnosticMessage,
  isModel3dDiagnostic,
  isSegmentImageDiagnostic,
  MODEL3D_NO_MATCH,
} from "@splayflo/wire";
import type { GenerationObservation } from "@/storage/synced/types";

type GenerationStatusInput = {
  active: GenerationObservation | null;
  finalized: GenerationObservation | null;
  unsent: boolean;
  uncertain: boolean;
  reconnecting: boolean;
  attention: boolean;
};

export type GenerationStatusIssue =
  | GenerationDiagnostic
  | "submission_uncertain"
  | "attention"
  | "no_result";

type GenerationStatus = {
  label: string;
  issue?: GenerationStatusIssue;
  dismissed?: true;
};

export function generationStatusLabel(input: GenerationStatusInput) {
  return describeGenerationStatus(input)?.label ?? null;
}

export function describeGenerationStatus({
  active,
  finalized,
  unsent,
  uncertain,
  reconnecting,
  attention,
}: GenerationStatusInput): GenerationStatus | null {
  if (active === null) {
    if (unsent) {
      return {
        label:
          "Waiting to send. Keep Muse open until the server accepts this run.",
      };
    }
    if (uncertain) {
      return {
        label:
          "Submission uncertain. Muse could not confirm acceptance after the server store changed.",
        issue: "submission_uncertain",
      };
    }
    if (finalized?.counts.delivered === 0) {
      const diagnostic = finalized.runs.find(
        ({ diagnostic: code, notice }) =>
          isSegmentImageDiagnostic(code) ||
          (finalized.target.kind === "model" &&
            isModel3dDiagnostic(code) &&
            // Repaired SAM results retain the old dismissed notice.
            (notice !== "dismissed" || code === MODEL3D_NO_MATCH))
      )?.diagnostic;
      if (
        isModel3dDiagnostic(diagnostic) ||
        isSegmentImageDiagnostic(diagnostic)
      ) {
        return {
          label: generationDiagnosticMessage(diagnostic),
          issue: diagnostic,
        };
      }
    }
    if (attention) {
      return { label: "Generation needs attention", issue: "attention" };
    }
    if (finalized?.progress.phase !== "finalized") {
      return null;
    }
    if (finalized.counts.delivered > 0) {
      return { label: "Delivered to history" };
    }
    if (finalized.progress.outcome === "canceled") {
      return { label: "Generation stopped" };
    }
    if (
      finalized.runs.length > 0 &&
      finalized.runs.every(({ notice }) => notice === "dismissed")
    ) {
      return finalized.target.kind === "model"
        ? null
        : { label: "No result was delivered", dismissed: true };
    }
    return { label: "No result was delivered", issue: "no_result" };
  }
  if (reconnecting) {
    return {
      label:
        "acceptedStoreId" in active
          ? "Reconnecting… Server accepted this run."
          : "Reconnecting…",
    };
  }
  if (active.progress.phase === "stopping") {
    return { label: "Stopping…" };
  }
  if (active.progress.phase === "queued") {
    return { label: "Accepted · Waiting for a free slot" };
  }
  if (active.runs.some(({ execution }) => execution === "executing")) {
    return { label: "Executing on the server…" };
  }
  if (
    active.runs.some(
      ({ execution, output }) =>
        execution === "succeeded" &&
        (output === "pending" || output === "storing")
    )
  ) {
    return { label: "Saving result…" };
  }
  if (
    active.runs.some(
      ({ execution, output, delivery }) =>
        execution === "succeeded" &&
        output === "ready" &&
        delivery === "pending"
    )
  ) {
    return { label: "Saving history…" };
  }
  return {
    label:
      active.counts.pending > 0
        ? "Accepted · Waiting for a free slot"
        : "Finalizing generation…",
  };
}
