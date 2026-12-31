import { indexedReferenceName } from "@splayflo/models/contracts/routing/indexedReferenceName";
import type { InputAssignment } from "@splayflo/models/contracts/types";
import type { PromptReferenceMention } from "@splayflo/uikit";
import { mapPromptReferenceMentions } from "@splayflo/uikit/canvas-domain";

export function kieReferenceName(index: number): string {
  return `image${index + 1}`;
}

/** Number each submitted use, even when several assignments share one uploaded file. */
export function resolveReferencePrompt(
  markdown: string,
  options: readonly PromptReferenceMention[],
  assignments: readonly InputAssignment[],
  missingName?: (mention: PromptReferenceMention) => string | undefined,
  namedImages = false,
  imageName = indexedReferenceName
): { text: string; missing?: PromptReferenceMention } {
  let missing: PromptReferenceMention | undefined;
  const text = mapPromptReferenceMentions(markdown, (mention) => {
    const source = options.find(
      (option) =>
        option.edgeId === mention.edgeId &&
        option.sourceId === mention.sourceId &&
        option.sourceHandle === mention.sourceHandle &&
        option.kind === mention.kind
    );
    if (!source) {
      const name = missingName?.(mention) ?? mention.name;
      missing ??= { ...mention, name };
      return `@${name}`;
    }
    const role = source.kind === "image" ? "references" : "referenceVideos";
    const index = assignments
      .filter((use) => use.role === role)
      .findIndex((use) => use.connectionKey === source.edgeId);
    // A wired upstream generator can still be waiting for its turn in the cascade.
    if (index < 0) {
      return `@${source.name}`;
    }
    return namedImages && source.kind === "image"
      ? `@${imageName(index)}`
      : `${source.name} (reference ${source.kind} ${index + 1})`;
  });
  return missing ? { text, missing } : { text };
}
