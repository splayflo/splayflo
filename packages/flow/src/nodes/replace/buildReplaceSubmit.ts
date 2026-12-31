import type { RoutingOperation } from "@splayflo/models/contracts/types";
import type { SubmissionInput } from "@splayflo/wire";
import type { PersistedOperationSubmit } from "@/nodes/llm/inputRouting/types";
import { checkReplaceImageLimits } from "./checkReplaceImageLimits";
import { readReplaceFormat } from "./readReplaceFormat";
import { readReplaceResolution } from "./readReplaceResolution";
import { replacementFormat } from "./replacementFormat";
import { replacementPrompt } from "./replacementPrompt";
import type { ReplaceImage, ReplacePlan } from "./types";

export function buildReplaceSubmit(
  plan: ReplacePlan,
  marked: ReplaceImage,
  operation: RoutingOperation,
  mock: boolean,
  resolution?: unknown
): PersistedOperationSubmit {
  const selected = readReplaceResolution(operation, resolution);
  if (selected.issue) {
    throw new Error(selected.issue);
  }
  const format = readReplaceFormat(operation, plan.source.mime);
  if (replacementFormat(marked.mime) !== format.value) {
    throw new Error(
      "Annotated image format does not match the original source. Prepare the replacement again."
    );
  }
  const images = [marked, ...plan.references];
  const prompt = replacementPrompt(plan);
  const settings = [...selected.settings, format];
  checkReplaceImageLimits(operation, images, prompt, settings);
  const inputs: SubmissionInput[] = [
    {
      kind: "text",
      inputKey: "authored:user",
      role: "prompt",
      origin: "user",
      text: prompt,
    },
    ...images.map(
      (_, index) =>
        ({
          kind: "image",
          inputKey: `replace:${index}`,
          role: "references",
          fileIndex: index,
        }) satisfies SubmissionInput
    ),
  ];
  return {
    version: 2,
    manifest: {
      version: 2,
      action: "replace",
      modelRef: operation.modelRef,
      operationId: operation.operationId,
      outputModality: "image",
      contract: { ...operation.contract },
      mock,
      inputs,
      settings,
    },
    assets: images.map((ref, fileIndex) => ({ fileIndex, ref: { ...ref } })),
  };
}
