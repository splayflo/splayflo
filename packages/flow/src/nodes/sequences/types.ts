import type { GenerationSequenceTag } from "@splayflo/wire";
import type { MediaRef } from "@/assets/types";
import type { GenerationDraft } from "@/llmHistory/types";
import type { PersistedOperationSubmit } from "@/nodes/llm/inputRouting/types";

export type SequencePrompt = {
  key: string;
  label: string;
  prompt: string;
  order: number;
};

export type SequencePair = {
  key: string;
  label: string;
  order: number;
  first: Extract<MediaRef, { kind: "image" }>;
  last: Extract<MediaRef, { kind: "image" }>;
};

export type SequenceRunTag = GenerationSequenceTag;

export type MediaSequenceChild = {
  input: PersistedOperationSubmit;
  gen: GenerationDraft;
  generateSeed: boolean;
  originals?: readonly MediaRef[];
  maxRequestBytes: number;
};
