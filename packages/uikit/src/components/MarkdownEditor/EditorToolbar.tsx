import type { Editor } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";
import * as React from "react";
import { Redo2, Undo2 } from "@/icons";
import { EditorActionButton } from "./EditorActionButton";
import { EDITOR_ACTIONS, TOOLBAR_ONLY_ACTIONS } from "./editorActions";
import type { PromptEditorBinding } from "./MarkdownEditor.types";
import { runPromptHistory } from "./runPromptHistory";

type EditorToolbarProps = {
  editor: Editor;
  /** A bound prompt's own history: Undo and Redo call it, and read it again on every change. */
  history?: PromptEditorBinding;
};

const NO_SUBSCRIPTION = () => () => undefined;

const HISTORY_BUTTON_CLASSES =
  "rounded p-1 text-muted-foreground transition-colors hover:bg-glass-inset-bg hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40";

export function EditorToolbar({ editor, history }: EditorToolbarProps) {
  const own = useEditorState({
    editor,
    selector: ({ editor: current }) => ({
      canRedo: current.can().redo(),
      canUndo: current.can().undo(),
    }),
  });
  // No editor transaction reports Redo becoming available after an Undo
  // through the binding, so its answers are read on its own changes.
  const subscribe = history?.subscribe ?? NO_SUBSCRIPTION;
  const boundUndo = React.useSyncExternalStore(
    subscribe,
    () => history?.canUndo() ?? false
  );
  const boundRedo = React.useSyncExternalStore(
    subscribe,
    () => history?.canRedo() ?? false
  );
  const canUndo = history === undefined ? own?.canUndo : boundUndo;
  const canRedo = history === undefined ? own?.canRedo : boundRedo;

  return (
    <div
      className="flex flex-wrap items-center gap-0.5 border-glass-inset-border border-b px-4 py-2"
      data-slot="editor-toolbar"
    >
      <button
        aria-label="Undo"
        className={HISTORY_BUTTON_CLASSES}
        disabled={!canUndo}
        onClick={() => {
          if (history === undefined) {
            editor.chain().focus().undo().run();
          } else {
            runPromptHistory(editor.view, history.undo);
          }
        }}
        onMouseDown={(event) => event.preventDefault()}
        title="Undo"
        type="button"
      >
        <Undo2 className="size-3.5" />
      </button>
      <button
        aria-label="Redo"
        className={HISTORY_BUTTON_CLASSES}
        disabled={!canRedo}
        onClick={() => {
          if (history === undefined) {
            editor.chain().focus().redo().run();
          } else {
            runPromptHistory(editor.view, history.redo);
          }
        }}
        onMouseDown={(event) => event.preventDefault()}
        title="Redo"
        type="button"
      >
        <Redo2 className="size-3.5" />
      </button>
      <span
        aria-hidden="true"
        className="mx-1 h-4 w-px bg-glass-inset-border"
      />
      {[...EDITOR_ACTIONS, ...TOOLBAR_ONLY_ACTIONS].map((action) => (
        <EditorActionButton action={action} editor={editor} key={action.id} />
      ))}
    </div>
  );
}
