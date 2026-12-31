import * as Y from "@splayflo/sync/document";
import { revisionOf } from "./graphState";
import { parseAgentPrompt } from "./parseAgentPrompt";
import { patchAgentPromptTree } from "./patchAgentPromptTree";
import {
  type PromptElement,
  promptElement,
  UnsupportedPromptError,
} from "./promptTree";
import { readAgentPromptTree } from "./readAgentPromptTree";
import { serializeAgentPrompt } from "./serializeAgentPrompt";

function supportedMarkdown(tree: PromptElement[]): string {
  const normalized = tree.length === 0 ? [promptElement("paragraph")] : tree;
  const markdown = serializeAgentPrompt(normalized);
  const revision = revisionOf(normalized);
  // Ordinary prose should read back as typed. Keep canonical escapes when
  // removing them would turn a literal into Markdown syntax or a reference.
  const readable = markdown.replace(/\\([.,!?;:'"()-])/gu, "$1");
  if (readable !== markdown) {
    try {
      if (revisionOf(parseAgentPrompt(readable)) === revision) {
        return readable;
      }
    } catch (error) {
      if (!(error instanceof UnsupportedPromptError)) {
        throw error;
      }
    }
  }
  if (revisionOf(parseAgentPrompt(markdown)) !== revision) {
    throw new UnsupportedPromptError(
      "The formatting cannot round-trip safely. Separate overlapping marks or simplify the affected Markdown."
    );
  }
  return markdown;
}

function referenceItems(
  fragment: Y.XmlFragment
): Map<string, Set<Y.XmlElement>> {
  const result = new Map<string, Set<Y.XmlElement>>();
  function visit(parent: Y.XmlFragment) {
    for (const child of parent.toArray()) {
      if (!(child instanceof Y.XmlElement)) {
        continue;
      }
      if (child.nodeName === "promptReference") {
        const key = revisionOf(child.getAttributes());
        const found = result.get(key) ?? new Set();
        found.add(child);
        result.set(key, found);
      } else {
        visit(child);
      }
    }
  }
  visit(fragment);
  return result;
}

export function readAgentPromptMarkdown(fragment: Y.XmlFragment): string {
  return supportedMarkdown(readAgentPromptTree(fragment));
}

/** The caller supplies its detached staging document and may discard it on failure. */
export function writeAgentPromptMarkdown(
  fragment: Y.XmlFragment,
  markdown: string
): void {
  const before = readAgentPromptTree(fragment);
  supportedMarkdown(before);
  const after = parseAgentPrompt(markdown);
  supportedMarkdown(after);
  const oldReferences = referenceItems(fragment);
  patchAgentPromptTree(fragment, before, after);
  if (revisionOf(readAgentPromptTree(fragment)) !== revisionOf(after)) {
    throw new UnsupportedPromptError(
      "The prompt shape could not be preserved by this edit."
    );
  }
  const newReferences = referenceItems(fragment);
  for (const [key, original] of oldReferences) {
    const current = newReferences.get(key) ?? new Set();
    if (
      [...original].filter((item) => current.has(item)).length <
      Math.min(original.size, current.size)
    ) {
      throw new UnsupportedPromptError(
        "A reference would have to move to a new block. Keep it in its existing paragraph."
      );
    }
  }
}
