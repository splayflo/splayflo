import { EditorContent, useEditor } from "@tiptap/react";
import { AnimatePresence } from "motion/react";
import * as React from "react";
import { ExpandBlock } from "@/components/ExpandBlock";
import { AtSign } from "@/icons";
import { cn } from "@/utils/cn";
import { EditorBubbleMenu } from "./EditorBubbleMenu";
import { EditorToolbar } from "./EditorToolbar";
import {
  EDITOR_PROSE_CLASSES,
  EDITOR_TOOL_BUTTON_CLASS,
} from "./MarkdownEditor.constants";
import type { MarkdownEditorProps } from "./MarkdownEditor.types";
import { markdownEditorExtensions } from "./markdownEditorExtensions";
import { PromptBinding } from "./PromptBinding";
import { PromptBindingBoundary } from "./PromptBindingBoundary";
import { PromptReferenceContext } from "./referenceMentions/PromptReferenceContext";
import {
  PromptReferenceInsert,
  type PromptReferenceInsertHandle,
} from "./referenceMentions/PromptReferenceInsert";

/**
 * A Markdown field. With a `binding` it edits a prompt's Yjs text instead,
 * inside a boundary that shows `value` read-only if binding fails.
 */
export function MarkdownEditor(props: MarkdownEditorProps) {
  if (props.binding === undefined) {
    return <MarkdownEditorSurface {...props} />;
  }
  return (
    <PromptBindingBoundary
      fallback={
        <MarkdownEditorSurface {...props} binding={undefined} readOnly />
      }
    >
      <MarkdownEditorSurface {...props} />
    </PromptBindingBoundary>
  );
}

function MarkdownEditorSurface({
  value,
  binding,
  onChange,
  onReady,
  variant = "compact",
  readOnly = false,
  placeholder,
  autoFocus = false,
  ariaLabel,
  className,
  cornerSpacer,
  referenceMentions,
}: MarkdownEditorProps) {
  const referenceField = React.useMemo(
    () =>
      referenceMentions ? { controls: referenceMentions, readOnly } : undefined,
    [readOnly, referenceMentions]
  );
  const placeholderRef = React.useRef(placeholder);
  const referencePasteRef = React.useRef(false);
  referencePasteRef.current = referenceMentions !== undefined;
  const referencePicker = React.useRef<PromptReferenceInsertHandle>(null);
  const [selectionToolbarOpen, setSelectionToolbarOpen] = React.useState(false);
  const initialized = React.useRef(false);
  const onChangeRef = React.useRef(onChange);
  onChangeRef.current = onChange;
  const onReadyRef = React.useRef(onReady);
  onReadyRef.current = onReady;
  // The Markdown the document is known to hold: what the editor last emitted,
  // or the value last applied to it. A `value` equal to it needs no check, and
  // serializing the whole document to compare doubled the cost of a keystroke.
  const syncedMarkdown = React.useRef<string | null>(null);
  const bindingRef = React.useRef(binding);
  bindingRef.current = binding;
  const fragment = binding?.fragment ?? null;
  const attributes = React.useMemo<Record<string, string>>(
    () => ({
      role: "textbox",
      ...(ariaLabel === undefined ? {} : { "aria-label": ariaLabel }),
      // Wired prompts can receive restored focus without adding a Tab stop.
      ...(readOnly ? { tabindex: "-1" } : {}),
    }),
    [ariaLabel, readOnly]
  );

  // A bound editor starts empty: the sync plugin renders the fragment into
  // it. A new fragment (a card restored by undo) needs a new editor.
  const editor = useEditor(
    {
      autofocus: autoFocus ? "end" : false,
      ...(fragment === null ? { content: value } : {}),
      contentType: "markdown",
      editable: !readOnly,
      extensions:
        fragment === null
          ? markdownEditorExtensions({
              placeholder: () => placeholderRef.current ?? "",
              acceptsReferencePaste: () => referencePasteRef.current,
            })
          : [
              ...markdownEditorExtensions({
                placeholder: () => placeholderRef.current ?? "",
                acceptsReferencePaste: () => referencePasteRef.current,
                undoRedo: false,
                trailingNode: false,
              }),
              PromptBinding.configure({
                fragment,
                history: () => bindingRef.current,
              }),
            ],
      editorProps: { attributes },
      onCreate: ({ editor: created }) => {
        initialized.current = true;
        onReadyRef.current?.(created);
      },
      onUpdate: ({ editor: updated }) => {
        // The canvas derives a bound prompt's string from its fragment.
        if (!initialized.current || bindingRef.current !== undefined) {
          return;
        }
        const markdown = updated.getMarkdown();
        syncedMarkdown.current = markdown;
        onChangeRef.current?.(markdown);
      },
    },
    [fragment]
  );

  React.useEffect(() => {
    if (editor && editor.options.editorProps.attributes !== attributes) {
      editor.setOptions({
        editorProps: { ...editor.options.editorProps, attributes },
      });
    }
  }, [editor, attributes]);

  React.useEffect(() => {
    if (!editor || fragment !== null || value === syncedMarkdown.current) {
      return;
    }
    syncedMarkdown.current = value;
    if (editor.getMarkdown() !== value) {
      editor.commands.setContent(value, {
        contentType: "markdown",
        emitUpdate: false,
      });
    }
  }, [editor, fragment, value]);

  React.useEffect(() => {
    if (placeholderRef.current !== placeholder) {
      placeholderRef.current = placeholder;
      // Refresh Placeholder's decorations without changing text, history, or selection.
      if (editor) {
        editor.view.updateState(editor.state);
      }
    }
  }, [editor, placeholder]);

  React.useEffect(() => {
    // Apply the focus attributes with the editability change. Changing
    // options is silent, so a wired prompt does not report its upstream text
    // as a user edit.
    editor?.setOptions({ editable: !readOnly, editorProps: { attributes } });
  }, [attributes, editor, readOnly]);

  // Tiptap's `autofocus` acts only when the editor is created. A field that
  // stays mounted, like the one InlineExpand moves into its pop, asks for
  // focus by turning `autoFocus` on. Without it, a touch or a press on the
  // padding pops the field with no focus, and then no blur can collapse it.
  // `view.focus()` keeps the selection and acts now: Tiptap's
  // `commands.focus()` waits a frame and can land after the pop has closed.
  // An editor that already has focus is left alone, so the caret a click
  // just placed is not overwritten.
  const autoFocusRef = React.useRef(autoFocus);
  React.useEffect(() => {
    const turnedOn = autoFocus && !autoFocusRef.current;
    autoFocusRef.current = autoFocus;
    if (turnedOn && editor && !editor.view.hasFocus()) {
      editor.view.focus();
      editor.commands.scrollIntoView();
    }
  }, [autoFocus, editor]);

  if (!editor) {
    return null;
  }

  const showToolbar = variant === "full" && !readOnly;
  const compact = variant === "compact";
  const showReferenceInsert = referenceMentions !== undefined && !readOnly;
  const scrollWholeField = compact && !showReferenceInsert;

  return (
    <div
      className={cn(
        "min-h-0 cursor-text select-text",
        scrollWholeField ? "block overflow-y-auto" : "flex flex-col",
        className
      )}
      data-slot="markdown-editor"
      data-variant={variant}
    >
      {!showReferenceInsert && cornerSpacer}
      <AnimatePresence initial={false}>
        {showReferenceInsert ? (
          <ExpandBlock containerClassName="shrink-0" key="reference-insert">
            <div
              className={cn(
                "flex items-start justify-between",
                compact ? "pb-1.5" : "px-4 pt-2"
              )}
            >
              <PromptReferenceInsert
                editor={editor}
                hideTrigger={compact && selectionToolbarOpen}
                options={referenceMentions.options}
                ref={referencePicker}
              />
              {cornerSpacer}
            </div>
          </ExpandBlock>
        ) : null}
      </AnimatePresence>
      {showToolbar ? <EditorToolbar editor={editor} history={binding} /> : null}
      {variant === "compact" && !readOnly ? (
        <EditorBubbleMenu
          editor={editor}
          onOpenChange={setSelectionToolbarOpen}
        >
          {showReferenceInsert ? (
            <button
              aria-haspopup="dialog"
              aria-label="Replace selection with reference"
              className={cn(
                EDITOR_TOOL_BUTTON_CLASS,
                "disabled:cursor-not-allowed disabled:opacity-50"
              )}
              disabled={referenceMentions.options.length === 0}
              onClick={(event) =>
                referencePicker.current?.openForSelection(event.currentTarget)
              }
              title="Replace selection with reference"
              type="button"
            >
              <AtSign aria-hidden className="size-3.5" />
            </button>
          ) : null}
        </EditorBubbleMenu>
      ) : null}
      <PromptReferenceContext.Provider value={referenceField}>
        <EditorContent
          className={cn(
            scrollWholeField
              ? "block min-h-full"
              : "flex min-h-0 flex-1 flex-col overflow-y-auto",
            showToolbar && "px-4 pt-2",
            EDITOR_PROSE_CLASSES
          )}
          editor={editor}
        />
      </PromptReferenceContext.Provider>
    </div>
  );
}
