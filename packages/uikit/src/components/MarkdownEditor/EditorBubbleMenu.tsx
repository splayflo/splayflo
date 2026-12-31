import type { Editor } from "@tiptap/core";
import { BubbleMenu } from "@tiptap/react/menus";
import { type ReactNode, useMemo, useRef } from "react";
import { EditorActionButton } from "./EditorActionButton";
import { EDITOR_ACTIONS } from "./editorActions";

type EditorBubbleMenuProps = {
  editor: Editor;
  children?: ReactNode;
  onOpenChange?: (open: boolean) => void;
};

export function EditorBubbleMenu({
  editor,
  children,
  onOpenChange,
}: EditorBubbleMenuProps) {
  const host = useRef<HTMLDivElement>(null);
  const visibilityChange = useRef(0);
  // EditorContent moves this same DOM node between field containers. A
  // replaced collaboration binding can already have destroyed its editor.
  const editable = editor.isDestroyed ? null : editor.view.dom;
  const options = useMemo(
    () => ({
      // Keep the toolbar inside the text scroller. The first line can use the
      // space below the selection without covering the field's corner controls.
      flip: () => ({ boundary: editable?.parentElement ?? undefined }),
      shift: { padding: 8 },
      // Tiptap reads this when it installs the plugin, after EditorContent
      // has moved the editable DOM into the field's scroll container.
      get scrollTarget() {
        return editable?.closest<HTMLElement>(".overflow-y-auto") ?? window;
      },
      onShow() {
        visibilityChange.current += 1;
        if (host.current) {
          host.current.inert = false;
        }
        onOpenChange?.(true);
      },
      onHide() {
        onOpenChange?.(false);
        const element = host.current;
        const parent = editable?.parentElement;
        if (!(element && parent)) {
          return;
        }
        // Tiptap detaches its host before onHide. Finish the popover exit in
        // its last position with the controls inert, including on rapid reselect.
        element.inert = true;
        parent.append(element);
        visibilityChange.current += 1;
        const exit = visibilityChange.current;
        const animations = element.getAnimations?.() ?? [];
        Promise.allSettled(
          animations.map((animation) => animation.finished)
        ).then(() => {
          if (exit === visibilityChange.current) {
            element.remove();
          }
        });
      },
    }),
    [editable, onOpenChange]
  );
  // inline: inherits the pop's z-40 stacking context, capped by overlay z-50
  return (
    <BubbleMenu
      className="inert:visible! flex w-max max-w-[calc(100vw-1rem)] animate-overlay-open inert:animate-overlay-close flex-wrap items-center gap-0.5 rounded-lg border border-glass-inset-border bg-glass-bg/95 p-1 shadow-lg backdrop-blur-md max-[21rem]:max-w-44"
      data-slot="editor-selection-toolbar"
      editor={editor}
      options={options}
      ref={host}
    >
      {children}
      {EDITOR_ACTIONS.map((action) => (
        <EditorActionButton
          action={action}
          editor={editor}
          holdFocus={false}
          key={action.id}
        />
      ))}
    </BubbleMenu>
  );
}
