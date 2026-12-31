import type { RoutingOperation } from "@splayflo/models/contracts/types";
import type { PersistedOperationSubmit } from "@/nodes/llm/inputRouting/types";
import type { FlowStorage } from "@/storage/types";
import { annotateReplacementSource } from "./annotateReplacementSource";
import { buildReplaceSubmit } from "./buildReplaceSubmit";
import { readReplaceFormat } from "./readReplaceFormat";
import { readReplacementSource } from "./readReplacementSource";
import { readReplaceResolution } from "./readReplaceResolution";
import type { ReplacePlan } from "./types";

/** Preflight the original before encoding or launching a job; retain canonical source provenance. */
export async function prepareReplaceSubmit(
  plan: ReplacePlan,
  media: FlowStorage["media"],
  operation: RoutingOperation,
  mock: boolean,
  resolution?: unknown
): Promise<{ plan: ReplacePlan; input: PersistedOperationSubmit }> {
  const original = await readReplacementSource(plan.source, media);
  const canonical = { ...plan, source: original.source };
  // Validate format and resolution before annotation work or storage writes.
  readReplaceFormat(operation, canonical.source.mime);
  const selected = readReplaceResolution(operation, resolution);
  if (selected.issue) {
    throw new Error(selected.issue);
  }
  const marked = await annotateReplacementSource(canonical, media);
  return {
    plan: canonical,
    input: buildReplaceSubmit(canonical, marked, operation, mock, resolution),
  };
}
