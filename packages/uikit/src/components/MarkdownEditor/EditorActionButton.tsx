import type { Editor } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";
import { cn } from "@/utils/cn";
import type { EditorAction } from "./editorActions";
import { EDITOR_TOOL_BUTTON_CLASS } from "./MarkdownEditor.constants";

type EditorActionButtonProps = {
  action: EditorAction;
  editor: Editor;
  /**
   * Keep DOM focus inside the editor while the button is pressed. The bubble
   * menu must pass `false`: Tiptap arms an internal `preventHide` flag on the
   * menu's own mousedown and clears it again when the resulting blur arrives.
   * A prevented mousedown never produces that blur, so the flag stays armed and
   * the next real blur is swallowed — the menu then stays open with the
   * selection lit after the editor has lost focus.
   */
  holdFocus?: boolean;
};

export function EditorActionButton({
  action,
  editor,
  holdFocus = true,
}: EditorActionButtonProps) {
  const active = useEditorState({
    editor,
    selector: ({ editor: current }) => action.isActive(current),
  });
  const Icon = action.icon;

  return (
    <button
      aria-label={action.label}
      aria-pressed={active}
      className={cn(
        EDITOR_TOOL_BUTTON_CLASS,
        active && "bg-glass-inset-bg text-foreground"
      )}
      onClick={() => action.run(editor)}
      onMouseDown={holdFocus ? (event) => event.preventDefault() : undefined}
      title={action.label}
      type="button"
    >
      <Icon className="size-3.5" />
    </button>
  );
}
