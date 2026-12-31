import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { ySyncPlugin } from "@tiptap/y-tiptap";
import type * as Y from "yjs";
import type { PromptEditorBinding } from "./MarkdownEditor.types";
import { runPromptHistory } from "./runPromptHistory";

type PromptBindingOptions = {
  /** The prompt's Yjs text; a new fragment needs a new editor. */
  fragment: Y.XmlFragment | null;
  /** The binding as it is now, read on every undo and redo. */
  history: () => PromptEditorBinding | undefined;
};

/**
 * Binds an editor to a prompt's Yjs text and sends every way to undo inside
 * it to the prompt's own history (Yjs editor model spec §5, `PromptBinding`):
 * the keys, the `undo` and `redo` commands, and the browser's own
 * `historyUndo` and `historyRedo`. The editor keeps no undo of its own.
 */
export const PromptBinding = Extension.create<PromptBindingOptions>({
  name: "promptBinding",

  addOptions() {
    return { fragment: null, history: () => undefined };
  },

  addProseMirrorPlugins() {
    const { fragment, history } = this.options;
    if (fragment === null) {
      return [];
    }
    return [
      ySyncPlugin(fragment),
      new Plugin({
        key: new PluginKey("promptBindingHistory"),
        props: {
          handleDOMEvents: {
            // As prosemirror-history does: the iPad's undo gesture and key and
            // the Edit menu may send this and no keydown.
            beforeinput: (view, event) => {
              if (
                event.inputType !== "historyUndo" &&
                event.inputType !== "historyRedo"
              ) {
                return false;
              }
              event.preventDefault();
              const binding = history();
              if (binding !== undefined) {
                runPromptHistory(
                  view,
                  event.inputType === "historyUndo"
                    ? binding.undo
                    : binding.redo
                );
              }
              return true;
            },
          },
        },
      }),
    ];
  },

  addKeyboardShortcuts() {
    const { history } = this.options;
    // Always handled, even with nothing to undo, so the browser never sees the key.
    const undo = () => {
      const binding = history();
      if (binding !== undefined) {
        runPromptHistory(this.editor.view, binding.undo);
      }
      return true;
    };
    const redo = () => {
      const binding = history();
      if (binding !== undefined) {
        runPromptHistory(this.editor.view, binding.redo);
      }
      return true;
    };
    return {
      "Mod-z": undo,
      "Shift-Mod-z": redo,
      "Mod-y": redo,
      // Russian keyboard layouts, as Tiptap's own undo maps them.
      "Mod-я": undo,
      "Shift-Mod-я": redo,
    };
  },

  addCommands() {
    const { history } = this.options;
    return {
      // Act only on a real run, never on a dry run (`can().undo()`). The
      // binding's undo rewrites the fragment, and y-tiptap dispatches that
      // into the editor itself: dispatching this transaction after it would
      // be a mismatched one.
      undo:
        () =>
        ({ tr, dispatch, view }) => {
          const binding = history();
          if (dispatch === undefined) {
            return binding?.canUndo() ?? false;
          }
          tr.setMeta("preventDispatch", true);
          if (binding !== undefined) {
            runPromptHistory(view, binding.undo);
          }
          return true;
        },
      redo:
        () =>
        ({ tr, dispatch, view }) => {
          const binding = history();
          if (dispatch === undefined) {
            return binding?.canRedo() ?? false;
          }
          tr.setMeta("preventDispatch", true);
          if (binding !== undefined) {
            runPromptHistory(view, binding.redo);
          }
          return true;
        },
    };
  },
});
