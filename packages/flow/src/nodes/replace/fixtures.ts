import { approvedFallbackModels, type ModelSummary } from "@splayflo/models";
import type { ReplaceImage, ReplaceInput, ReplaceSetup } from "./types";
export const REPLACE_MODEL = "fal:openai/gpt-image-2.6/flare";
export const REPLACE_MODELS: readonly string[] = [
  REPLACE_MODEL,
  "fal:openai/gpt-image-2.5/flare",
  "fal:google/nano-banana-2.1",
  "fal:meta/muse-image",
  "fal:microsoft/mai-image-2.7",
  "fal:microsoft/mai-image-2.7/flash",
];
export const REPLACE_OPERATION = "image-references";

// Synthetic authenticated discovery over the actual reviewed operations.
export function replaceCatalog(
  defaultRef = REPLACE_MODEL,
  finder = "vercel:openai/gpt-6-luna"
): ModelSummary[] {
  return approvedFallbackModels().map((model) => ({
    ...model,
    operationSummaries: model.operationSummaries?.map((summary) => {
      if (model.id === finder && summary.operationId === "text-generation") {
        return { ...summary, museActions: { findObjects: true } };
      }
      if (
        summary.operationId === REPLACE_OPERATION &&
        (model.id === defaultRef || REPLACE_MODELS.includes(model.id))
      ) {
        return {
          ...summary,
          museActions: {
            replace: model.id === defaultRef ? "default" : "eligible",
          },
        };
      }
      return summary;
    }),
  }));
}

export const SOURCE = {
  kind: "image",
  assetId: "a".repeat(64),
  mime: "image/png",
  size: 100,
  width: 1000,
  height: 600,
  name: "Room",
} satisfies ReplaceImage;
export const REFERENCE = {
  ...SOURCE,
  assetId: "b".repeat(64),
  name: "Chair",
} satisfies ReplaceImage;
export const SETUP = {
  source: SOURCE,
  regions: [
    { id: "r", name: "Chair", x: 0.2, y: 0.3, width: 0.1, height: 0.4 },
  ],
  pairs: [
    {
      id: "p",
      targetIds: ["r"],
      referenceId: "ref",
      note: "Keep the light.",
      enabled: true,
    },
  ],
} satisfies ReplaceSetup;
export const INPUTS = [
  {
    edgeId: "src",
    index: 1,
    name: "Room",
    image: SOURCE,
    intent: { kind: "automatic" },
    role: "sourceImage",
  },
  {
    edgeId: "ref",
    index: 2,
    name: "Chair",
    image: REFERENCE,
    intent: { kind: "automatic" },
    role: "references",
  },
] satisfies ReplaceInput[];
