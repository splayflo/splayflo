import {
  encodePromptReferenceToken,
  mapPromptReferenceMentions,
} from "@splayflo/uikit/canvas-domain";

/** Rewrite the Markdown that seeds the pasted node's bound User prompt. */
export function remapPromptReferences(
  data: Record<string, unknown>,
  nodeIds: ReadonlyMap<string, string>,
  edgeIds: ReadonlyMap<string, string>,
  idFactory: () => string
): Record<string, unknown> {
  if (data.kind !== "llmVideo" || typeof data.userPrompt !== "string") {
    return data;
  }
  // An omitted wire can still have several mentions. Give them one fresh
  // identity so repairing the copy cannot take over a wire on the original.
  const omitted = new Map<string, string>();
  const missingId = (key: string): string => {
    const prior = omitted.get(key);
    if (prior !== undefined) {
      return prior;
    }
    const id = idFactory();
    omitted.set(key, id);
    return id;
  };
  const userPrompt = mapPromptReferenceMentions(data.userPrompt, (mention) =>
    encodePromptReferenceToken({
      ...mention,
      edgeId:
        edgeIds.get(mention.edgeId) ?? missingId(`wire:${mention.edgeId}`),
      sourceId:
        nodeIds.get(mention.sourceId) ??
        missingId(`source:${mention.sourceId}`),
    })
  );
  return userPrompt === data.userPrompt ? data : { ...data, userPrompt };
}
