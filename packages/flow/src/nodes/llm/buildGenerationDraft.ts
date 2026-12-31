import {
  FAL_MODELS,
  type ModelSummary,
  parseModelRef,
  runVariantFor,
} from "@splayflo/models";
import type { GenerationDraft } from "@/llmHistory/types";
import type {
  LlmImageSettings,
  LlmTextSettings,
  LlmVideoSettings,
} from "./types";

export type GenerationDraftInput = {
  modelRef: string;
  hasImageInput: boolean;
  /** A camera path is wired; only a video run takes one. */
  hasCameraPath?: boolean;
  models: readonly Pick<ModelSummary, "id" | "name">[];
} & (
  | { modality: "text"; settings: LlmTextSettings | undefined }
  | { modality: "image"; settings: LlmImageSettings | undefined }
  | { modality: "video"; settings: LlmVideoSettings | undefined }
);

/** The same messages the server returns for the same cases. */
function noVariantError(
  modelRef: string,
  hasImageInput: boolean,
  hasCameraPath: boolean
): string {
  const modelId = parseModelRef(modelRef)?.modelId ?? modelRef;
  const entry = FAL_MODELS.find((model) => model.id === modelId);
  if (hasCameraPath) {
    return entry?.camera !== undefined && !hasImageInput
      ? "Camera controls need a start image"
      : `Model "${modelId}" has no camera controls`;
  }
  return entry === undefined
    ? `Model "${modelId}" is not a curated fal model`
    : `Model "${modelId}" does not accept an input image`;
}

/**
 * What a run will record about itself. Fails exactly where the server would
 * refuse the run: `runVariantFor` and `buildFalInput` share `pickFalEndpoint`,
 * camera path included.
 */
export function buildGenerationDraft(
  input: GenerationDraftInput
): { ok: true; draft: GenerationDraft } | { ok: false; error: string } {
  const hasCameraPath = input.hasCameraPath === true;
  const variant = runVariantFor(
    input.modelRef,
    input.modality,
    input.hasImageInput,
    hasCameraPath
  );
  if (variant === undefined) {
    return {
      ok: false,
      error: noVariantError(input.modelRef, input.hasImageInput, hasCameraPath),
    };
  }
  const modelName =
    input.models.find((model) => model.id === input.modelRef)?.name ??
    parseModelRef(input.modelRef)?.modelId ??
    input.modelRef;
  const base = {
    modelRef: input.modelRef,
    modelName,
    operation: variant.operation,
    ...(variant.endpoint === undefined ? {} : { endpoint: variant.endpoint }),
  };
  if (input.modality === "text") {
    return {
      ok: true,
      draft: { ...base, modality: "text", settings: input.settings ?? {} },
    };
  }
  if (input.modality === "image") {
    return {
      ok: true,
      draft: { ...base, modality: "image", settings: input.settings ?? {} },
    };
  }
  return {
    ok: true,
    draft: { ...base, modality: "video", settings: input.settings ?? {} },
  };
}
