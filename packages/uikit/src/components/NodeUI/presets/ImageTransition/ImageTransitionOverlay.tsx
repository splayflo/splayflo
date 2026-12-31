import { useEffect, useRef } from "react";
import { Button } from "@/components/Button";
import { EditorOverlay } from "@/components/EditorOverlay/EditorOverlay";
import { useEditorKeyGuard } from "@/components/EditorOverlay/useEditorKeyGuard";
import {
  ImageTransitionEditor,
  type ImageTransitionEditorProps,
} from "./ImageTransitionEditor";

export type ImageTransitionHistory = {
  onKey: (event: KeyboardEvent) => boolean;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
};

/** The same editor as Storybook, inside the shared, canvas-safe overlay. */
export function ImageTransitionOverlay({
  onClose,
  history,
  ...editor
}: ImageTransitionEditorProps & {
  onClose: () => void;
  history?: ImageTransitionHistory;
}) {
  const root = useRef<HTMLDivElement>(null);
  const guard = useEditorKeyGuard({
    rootRef: root,
    slot: "image-transition-overlay",
    onKey: (event) => history?.onKey(event) ?? false,
  });
  useEffect(() => {
    root.current?.focus();
  }, []);
  return (
    <EditorOverlay
      dataSlot="image-transition-overlay"
      onClose={onClose}
      title="Image Transition"
    >
      {/* biome-ignore lint/a11y/noNoninteractiveElementInteractions: focused editor root contains keyboard events within the overlay. */}
      {/* biome-ignore lint/a11y/noStaticElementInteractions: the shared editor key guard handles this focus boundary. */}
      <div
        className="min-h-0 flex-1 overflow-y-auto"
        onKeyDown={guard.onKeyDown}
        ref={root}
        tabIndex={-1}
      >
        <ImageTransitionEditor
          {...editor}
          actions={
            <>
              {history && (
                <>
                  <Button
                    disabled={!history.canUndo}
                    onClick={history.undo}
                    size="xs"
                    variant="outline"
                  >
                    Undo
                  </Button>
                  <Button
                    disabled={!history.canRedo}
                    onClick={history.redo}
                    size="xs"
                    variant="outline"
                  >
                    Redo
                  </Button>
                </>
              )}
              {editor.actions}
            </>
          }
        />
      </div>
    </EditorOverlay>
  );
}
