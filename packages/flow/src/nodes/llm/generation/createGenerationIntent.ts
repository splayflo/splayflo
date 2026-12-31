import type { GenerationTarget, SubmissionManifest } from "@splayflo/wire";
import type { GenerationDraft } from "@/llmHistory/types";
import type { PersistedOperationSubmit } from "@/nodes/llm/inputRouting/types";
import { randomSeed } from "@/nodes/llm/randomSeed";
import { mintJobId } from "@/nodes/llm/video/mintJobId";
import { replacementResultMime } from "@/nodes/replace/replacementResultMime";
import type { MediaSequenceChild } from "@/nodes/sequences/types";
import type { GenerationIntent } from "@/storage/synced/types";

export type GenerationRunInput = {
  input: PersistedOperationSubmit;
  gen: GenerationDraft;
  runCount: number;
  generateSeed?: boolean;
  children?: readonly MediaSequenceChild[];
};

export function createGenerationIntent(
  target: GenerationTarget,
  run: GenerationRunInput
): GenerationIntent {
  const planned =
    run.children ?? Array.from({ length: run.runCount }, () => run);
  const children = planned.map((child, launchIndex) => {
    const { input, gen, generateSeed } = structuredClone(child);
    const hashes = Object.fromEntries(
      input.assets.map(({ fileIndex, ref }) => [fileIndex, ref.assetId])
    );
    const preparedHashes = new Set(Object.values(hashes));
    const comparisonHashes = (gen.inputMedia ?? []).map(
      ({ assetId }) => assetId
    );
    const extraHashes = (gen.inputAssetIds ?? []).filter(
      (hash) => !preparedHashes.has(hash)
    );
    const originals = [...new Set([...comparisonHashes, ...extraHashes])];
    // Replace retains its clean originals in the submitted comparison order.
    const outputMime = replacementResultMime(gen);
    const retained = outputMime === undefined ? originals : comparisonHashes;
    const manifest = input.manifest;
    const submission: SubmissionManifest =
      generateSeed && !manifest.settings.some(({ key }) => key === "seed")
        ? {
            ...manifest,
            settings: [
              ...manifest.settings,
              { key: "seed", value: randomSeed(), origin: "generated" },
            ],
          }
        : manifest;
    return {
      runId:
        target.kind === "text"
          ? `tj_${crypto.randomUUID()}`
          : mintJobId(target.kind),
      launchIndex,
      submission,
      assets: hashes,
      gen: {
        ...gen,
        operationSettings: submission.settings,
        ...(gen.request === undefined
          ? {}
          : { request: { ...gen.request, manifest: submission } }),
      },
      originals: retained,
      requirements: outputMime === undefined ? {} : { outputMime },
    };
  });
  return {
    ...target,
    version: 1,
    batchId: crypto.randomUUID(),
    startedAt: Date.now(),
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    children,
  };
}
