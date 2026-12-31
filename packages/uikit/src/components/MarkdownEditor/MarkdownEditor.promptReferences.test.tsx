import { expect, test } from "bun:test";
import type { Editor } from "@tiptap/core";
import { createRoot } from "react-dom/client";
import * as Y from "yjs";
import { MarkdownEditor } from "./MarkdownEditor";
import { markdownToPromptFragment } from "./markdownToPromptFragment";
import { promptFragmentToMarkdown } from "./promptFragmentToMarkdown";
import type { PromptReferenceMention } from "./referenceMentions/types";

const still = {
  edgeId: "e1",
  kind: "image",
  name: "Hill",
  sourceId: "pic",
  sourceHandle: "out",
} satisfies PromptReferenceMention;
const clip = {
  edgeId: "e2",
  kind: "video",
  name: "Morning mist",
  sourceId: "movie",
  sourceHandle: null,
} satisfies PromptReferenceMention;

function token(mention: PromptReferenceMention) {
  return `:muse-ref[${encodeURIComponent(JSON.stringify(mention))}]`;
}

const saved = `Compare ${token(still)} with ${token(clip)}`;

for (const bound of [false, true]) {
  test(`reopens ${bound ? "synced" : "plain"} references as chips without rewriting saved names or connections`, async () => {
    const source = new Y.Doc();
    const restored = new Y.Doc();
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    try {
      markdownToPromptFragment(saved, source.getXmlFragment("prompt"));
      Y.applyUpdate(restored, Y.encodeStateAsUpdate(source));
      const fragment = restored.getXmlFragment("prompt");
      expect(promptFragmentToMarkdown(fragment)).toBe(saved);
      const binding = bound
        ? {
            fragment,
            undo: () => {},
            redo: () => {},
            canUndo: () => false,
            canRedo: () => false,
            subscribe: () => () => {},
          }
        : undefined;
      const editor = await new Promise<Editor>((resolve) => {
        root.render(
          <MarkdownEditor
            binding={binding}
            onReady={resolve}
            referenceMentions={{ options: [{ ...still, name: "New title" }] }}
            value={bound ? "" : saved}
          />
        );
      });
      expect(editor.getMarkdown()).toBe(saved);
      const labels = Array.from(
        host.querySelectorAll("[data-reference-edge] button"),
        (button) => button.getAttribute("aria-label")
      );
      expect(labels).toEqual([
        "New title, connected reference",
        "Morning mist, missing reference",
      ]);
      expect(promptFragmentToMarkdown(fragment)).toBe(saved);
    } finally {
      root.unmount();
      host.remove();
      restored.destroy();
      source.destroy();
    }
  });
}
