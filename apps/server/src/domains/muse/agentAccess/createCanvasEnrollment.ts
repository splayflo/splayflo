import type { SharedCanvasManifest } from "@splayflo/sync";
import type { createAgentAccess } from "./createAgentAccess";

/** Fences old writers. Only a verified import can establish a legacy baseline. */
export function createCanvasEnrollment(deps: {
  access: ReturnType<typeof createAgentAccess>;
  now: () => number;
}) {
  return (
    personId: string,
    canvasId: string,
    input: { enrollmentId: string; manifest?: SharedCanvasManifest }
  ) =>
    deps.access.mutateOwner(personId, canvasId, (tx) => {
      const scope = { personId, storeId: tx.storeId, canvasId };
      const state = deps.access.store.canvas(scope);
      if (state?.retiredAt != null || tx.readCanvas() === null) {
        return { kind: "refused", code: "unavailable" };
      }
      if (
        deps.access.store.pendingReplacement(scope, deps.now()) !== undefined
      ) {
        return { kind: "refused", code: "replacement_pending" };
      }
      if (state?.eligibility === "eligible") {
        return {
          kind: "eligible",
          enrollmentId: state.enrollmentId ?? input.enrollmentId,
        };
      }
      if (input.manifest !== undefined) {
        return { kind: "refused", code: "baseline_source_required" };
      }
      const enrollmentId = state?.enrollmentId ?? input.enrollmentId;
      deps.access.store.enrollCanvas(scope, enrollmentId, deps.now());
      return { kind: "enrolling", enrollmentId };
    })?.value ?? null;
}
