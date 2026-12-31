import {
  GENERATION_MAX_SEQUENCE_CHILDREN,
  isGenerationSequenceTag,
} from "@splayflo/wire";
import { isPersistedOperationSubmit } from "@/nodes/llm/inputRouting/isPersistedOperationSubmit";
import { randomSeed } from "@/nodes/llm/randomSeed";
import { requestBodyTooLarge } from "@/nodes/llm/requestBodyTooLarge";
import { requestBodyTooLargeError } from "@/nodes/llm/requestBodyTooLargeError";
import type { MediaJobModality } from "@/nodes/llm/types";
import type { MediaSequenceChild } from "@/nodes/sequences/types";

/** Freeze and check every request before either dispatcher records the first job. */
export function prepareMediaSequence(
  modality: MediaJobModality,
  count: number,
  children: readonly MediaSequenceChild[]
): { ok: true; children: MediaSequenceChild[] } | { ok: false; error: string } {
  if (
    count !== children.length ||
    children.length < 1 ||
    children.length > GENERATION_MAX_SEQUENCE_CHILDREN
  ) {
    return {
      ok: false,
      error: `A sequence must contain between 1 and ${GENERATION_MAX_SEQUENCE_CHILDREN} runs.`,
    };
  }
  const prepared: MediaSequenceChild[] = [];
  for (const child of children) {
    if (
      !(
        child &&
        isGenerationSequenceTag(child.gen.sequence, modality) &&
        Number.isFinite(child.maxRequestBytes)
      ) ||
      child.maxRequestBytes <= 0 ||
      !isPersistedOperationSubmit(child.input) ||
      child.input.manifest.outputModality !== modality ||
      child.gen.modality !== modality ||
      child.gen.modelRef !== child.input.manifest.modelRef ||
      child.gen.operation !== child.input.manifest.operationId
    ) {
      return {
        ok: false,
        error: `Sequence request ${prepared.length + 1} is invalid.`,
      };
    }
    const copy = structuredClone(child);
    const { input, gen, originals } = copy;
    const seed = input.manifest.settings.find(
      (setting) => setting.key === "seed"
    );
    if (
      child.generateSeed &&
      (seed === undefined || seed.origin === "generated")
    ) {
      input.manifest.settings = [
        ...input.manifest.settings.filter((setting) => setting.key !== "seed"),
        { key: "seed", origin: "generated", value: randomSeed() },
      ];
    }
    if (
      requestBodyTooLarge(
        input.manifest,
        input.assets.map(({ ref }) => ref.size),
        child.maxRequestBytes
      )
    ) {
      return {
        ok: false,
        error: `${child.gen.sequence.label}: ${requestBodyTooLargeError(child.maxRequestBytes)}`,
      };
    }
    prepared.push({
      ...copy,
      generateSeed: false,
      input,
      gen: {
        ...gen,
        request: input,
        operationSettings: input.manifest.settings,
        inputAssetIds: input.assets.map(({ ref }) => ref.assetId),
        ...(originals === undefined ? {} : { inputMedia: originals }),
      },
    });
  }
  return { ok: true, children: prepared };
}
