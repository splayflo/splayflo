import {
  type NativePromptSnapshot,
  replaceNativePromptSnapshot,
} from "@splayflo/sync";
import {
  markdownToPromptFragment,
  promptFragmentToMarkdown,
} from "@splayflo/uikit";
import * as Y from "yjs";

export function nativePromptSnapshotMarkdown(
  snapshot: NativePromptSnapshot
): string {
  const doc = new Y.Doc();
  try {
    const fragment = doc.getXmlFragment("prompt");
    replaceNativePromptSnapshot(fragment, snapshot);
    return promptFragmentToMarkdown(fragment);
  } finally {
    doc.destroy();
  }
}

export function nativeAgentPromptMarkdown(markdown: string): string {
  const doc = new Y.Doc();
  try {
    const fragment = doc.getXmlFragment("prompt");
    markdownToPromptFragment(markdown, fragment);
    return promptFragmentToMarkdown(fragment);
  } finally {
    doc.destroy();
  }
}
