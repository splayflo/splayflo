import type { GenerationMutation } from "@splayflo/sync";
import type { GenerationKind, GenerationTarget } from "@splayflo/wire";

const NODE_KINDS: Readonly<Record<string, GenerationKind>> = {
  llmText: "text",
  llmImage: "image",
  llmVideo: "video",
  llmAudio: "audio",
  replace: "image",
  segmentImage: "image",
  imageUpscale: "image",
  videoUpscale: "video",
  model3d: "model",
};

export function generationNodeModality(
  kind: unknown
): GenerationKind | undefined {
  return typeof kind === "string" && Object.hasOwn(NODE_KINDS, kind)
    ? NODE_KINDS[kind]
    : undefined;
}

/** Bind execution to the current node map and its server-read kind. */
export function readGenerationTarget(
  mutation: GenerationMutation,
  target: GenerationTarget
) {
  const node = mutation.readNode(target.canvasId, target.nodeId);
  if (!node) {
    return { ok: false, reason: "target_missing" } satisfies {
      ok: false;
      reason: "target_missing";
    };
  }
  if (
    generationNodeModality(node.type) !== target.kind ||
    node.incarnation.client !== target.incarnation.client ||
    node.incarnation.clock !== target.incarnation.clock
  ) {
    return { ok: false, reason: "target_changed" } satisfies {
      ok: false;
      reason: "target_changed";
    };
  }
  return { ok: true, node } satisfies { ok: true; node: typeof node };
}
