import { parseModelRef } from "@splayflo/models";
import {
  type AppendGenerationVersionInput,
  type AppendGenerationVersionOptions,
  appendGenerationVersion,
} from "@splayflo/sync";
import type { MediaRef } from "@/assets/types";
import type {
  FlowLlmHistoryRecord,
  FlowLlmHistoryVersion,
  GenerationMeta,
} from "./types";

export type AppendLlmHistoryVersionInput = Omit<
  AppendGenerationVersionInput<MediaRef, GenerationMeta>,
  "modelId"
>;
export type AppendLlmHistoryVersionOptions = AppendGenerationVersionOptions;

export function appendLlmHistoryVersion(
  record: FlowLlmHistoryRecord,
  input: AppendLlmHistoryVersionInput,
  options?: AppendLlmHistoryVersionOptions
): { record: FlowLlmHistoryRecord; version: FlowLlmHistoryVersion | null } {
  const { modelRef } = input.gen;
  return appendGenerationVersion(
    record,
    { ...input, modelId: parseModelRef(modelRef)?.modelId ?? modelRef },
    options
  );
}
