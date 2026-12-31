import type { Editor } from "@tiptap/core";
import { AnimatePresence } from "motion/react";
import * as React from "react";
import { InlineExpand } from "@/components/InlineExpand";
import { applyTiptapCaret } from "@/components/MarkdownEditor/applyTiptapCaret";
import type { PromptReferenceControls } from "@/components/MarkdownEditor/referenceMentions/PromptReferenceContext";
import type { TiptapCaretRange } from "@/components/MarkdownEditor/rememberTiptapCaret";
import { rememberTiptapCaret } from "@/components/MarkdownEditor/rememberTiptapCaret";
import { Maximize2 } from "@/icons";
import { cn } from "@/utils/cn";
import { IconButton } from "../Button/IconButton";
import { EditorOverlay } from "../EditorOverlay";
import { MarkdownEditor, type PromptEditorBinding } from "../MarkdownEditor";
import { pickSizeClassNames } from "./pickSizeClassNames";

export type ExpandableTextareaProps = {
  value: string;
  onValueChange?: (next: string) => void;
  /**
   * Edits a prompt's Yjs text, inline and maximized alike; `value` is then
   * shown only if binding fails, and `onValueChange` is not called.
   */
  binding?: PromptEditorBinding;
  referenceMentions?: PromptReferenceControls;
  /** Accessible name for the field, and the title of the expanded editor. */
  label: string;
  placeholder?: string;
  readOnly?: boolean;
  /** Classes for the inline markdown field. */
  className?: string;
  /** The expanded editor instance, once Tiptap has created it. */
  onEditorReady?: (editor: Editor) => void;
  /**
   * Size the resting field to its text: one line when empty, growing to four,
   * then scrolling. Typing always happens in the pop, so the card only has to
   * show the start of what the field holds.
   */
  autoGrow?: boolean;
};

/**
 * A markdown field that pops out of the canvas, then maximize into a fullscreen
 * editor. The value is a raw string in both modes and writes through on every
 * keystroke — there is no draft to save or discard.
 */
export function ExpandableTextarea({
  value,
  onValueChange,
  binding,
  referenceMentions,
  label,
  placeholder,
  readOnly = false,
  className,
  onEditorReady,
  autoGrow = false,
}: ExpandableTextareaProps) {
  const [overlayOpen, setOverlayOpen] = React.useState(false);
  const caretRef = React.useRef<TiptapCaretRange | null>(null);
  const { sizeClassName, restClassName } = pickSizeClassNames(className);
  const restTokens = restClassName.split(/\s+/).filter((token) => token !== "");
  const restHasBackground = restTokens.some((token) => token.startsWith("bg-"));
  const typographyRestClassName = restTokens
    .filter((token) => !(token.startsWith("bg-") || token.startsWith("border")))
    .join(" ");

  const handleCloseOverlay = React.useCallback(() => {
    setOverlayOpen(false);
  }, []);

  return (
    <>
      <InlineExpand
        className={cn(sizeClassName, autoGrow ? "min-h-10" : "h-24 max-h-24")}
        disabled={readOnly}
        overlayOpen={overlayOpen}
      >
        {({ popped }) => {
          function handleReady(editor: Editor) {
            onEditorReady?.(editor);
            editor.on("selectionUpdate", () => {
              caretRef.current = rememberTiptapCaret(editor);
            });
            if (popped) {
              const caret = caretRef.current;
              if (caret) {
                applyTiptapCaret(editor, caret);
              }
              editor.commands.focus();
            }
            caretRef.current = rememberTiptapCaret(editor);
          }

          return overlayOpen ? null : (
            <>
              <MarkdownEditor
                ariaLabel={label}
                autoFocus={popped}
                binding={binding}
                className={cn(
                  "h-full min-h-0 px-3 py-2",
                  !popped && "rounded-field border border-input/80",
                  !(popped || restHasBackground) && "bg-transparent",
                  !popped && restClassName,
                  // Four 22px lines, 16px padding, 2px border.
                  !popped && autoGrow && "max-h-[106px]",
                  popped && typographyRestClassName,
                  popped &&
                    "nodrag nopan nowheel min-h-0 border-0 bg-transparent shadow-none"
                )}
                cornerSpacer={
                  <div
                    aria-hidden="true"
                    className={cn(
                      "nodrag sticky top-0 float-right -mr-2 w-9",
                      // A growing field sizes to its floats too: one line
                      // tall, the spacer keeps an empty field at one line.
                      autoGrow && !popped ? "h-5.5" : "h-8"
                    )}
                    data-slot="editor-corner-spacer"
                  />
                }
                onChange={onValueChange}
                onReady={handleReady}
                placeholder={placeholder}
                readOnly={readOnly}
                referenceMentions={referenceMentions}
                value={value}
                variant="compact"
              />
              <IconButton
                className={cn(
                  "nodrag absolute right-1 z-10 bg-glass-bg/92 text-muted-foreground",
                  // 28px button centred on the first line of a growing field.
                  autoGrow && !popped ? "top-1.5" : "top-1"
                )}
                icon={Maximize2}
                label={`Expand ${label}`}
                onClick={() => setOverlayOpen(true)}
                onMouseDown={(event) => {
                  event.preventDefault();
                }}
                size="xs"
                variant="ghost"
              />
            </>
          );
        }}
      </InlineExpand>
      <AnimatePresence>
        {overlayOpen ? (
          <EditorOverlay
            dataSlot="expandable-textarea-overlay"
            key="overlay"
            onClose={handleCloseOverlay}
            title={label}
          >
            <MarkdownEditor
              ariaLabel={label}
              autoFocus
              binding={binding}
              className="h-full"
              onChange={onValueChange}
              onReady={onEditorReady}
              placeholder={placeholder}
              readOnly={readOnly}
              referenceMentions={referenceMentions}
              value={value}
              variant="full"
            />
          </EditorOverlay>
        ) : null}
      </AnimatePresence>
    </>
  );
}
