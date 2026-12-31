import { AnimatePresence } from "motion/react";
import * as React from "react";
import { InlineExpand } from "@/components/InlineExpand";
import { applyTiptapCaret } from "@/components/MarkdownEditor/applyTiptapCaret";
import type { TiptapCaretRange } from "@/components/MarkdownEditor/rememberTiptapCaret";
import { rememberTiptapCaret } from "@/components/MarkdownEditor/rememberTiptapCaret";
import { Maximize2, RefreshCw } from "@/icons";
import { cn } from "@/utils/cn";
import { Button } from "../../../Button";
import { IconButton } from "../../../Button/IconButton";
import { MarkdownEditor } from "../../../MarkdownEditor";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "../../../Tooltip";
import type { Version } from "../../../VersionPicker";
import { VersionPicker } from "../../../VersionPicker";
import { Node } from "../../Node";
import {
  NODE_BODY_PAD_X_CLASS,
  NODE_SOCKET_SEAT_CLASS,
  NODE_SOCKET_SEAT_LAYER_CLASS,
} from "../../Node/Node.tokens";
import { NodeSocket } from "../../NodeSocket";
import { useHoverResizer } from "../useHoverResizer/useHoverResizer";
import { OpenFileButton } from "./OpenFileButton";
import type { TextEditorNodeProps } from "./TextEditorNode.types";
import { TextEditorOverlay } from "./TextEditorOverlay";

export const TEXT_EDITOR_MIN_WIDTH = 256;
export const TEXT_EDITOR_MIN_HEIGHT = 240;
export const TEXT_EDITOR_MAX_WIDTH = 720;
export const TEXT_EDITOR_MAX_HEIGHT = 640;

const REFRESH_DISABLED_WHILE_DIRTY_REASON =
  "Save or discard changes before importing";

export function TextEditorNode({
  title,
  chatOriginHandleId,
  naming,
  hint,
  value,
  history,
  importControl,
  openFile,
  isSaving = false,
  state = "idle",
  errorMessage,
  readOnly = false,
  lifted = false,
  resizable = false,
  autoFocus = false,
  onSizeChange,
  onCommit,
  registerDraftSave,
  onDirtyChange,
  onEditorReady,
  headerActions,
  children,
  className,
}: TextEditorNodeProps) {
  const [expanded, setExpanded] = React.useState(false);
  const [draft, setDraft] = React.useState(value);
  const draftRef = React.useRef(value);
  const revision = React.useRef(0);
  const confirmed = React.useRef<{
    revision: number;
    markdown: string;
  } | null>(null);
  const saving = React.useRef<{
    revision: number;
    markdown: string;
    result: Promise<boolean>;
  } | null>(null);
  const caretRef = React.useRef<TiptapCaretRange | null>(null);
  const spawnAutoFocusRef = React.useRef(autoFocus);
  const poppedRef = React.useRef(false);

  // Synced during render, not in an effect: an effect commits one render with
  // the old draft against the new value, which reads as dirty, and a dirty
  // node disables its version picker, closing the list the user is in.
  const [prevValue, setPrevValue] = React.useState(value);
  if (prevValue !== value) {
    setPrevValue(value);
    const submitted = saving.current ?? confirmed.current;
    const hasNewerDraft =
      submitted?.markdown === value && submitted.revision !== revision.current;
    if (!hasNewerDraft && draftRef.current === prevValue) {
      draftRef.current = value;
      setDraft(value);
    }
  }

  const dirty = !readOnly && draft !== value;

  React.useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  const handleDraftChange = React.useCallback((markdown: string) => {
    if (draftRef.current === markdown) {
      return;
    }
    draftRef.current = markdown;
    revision.current += 1;
    setDraft(markdown);
  }, []);

  const handleDiscard = React.useCallback(() => {
    handleDraftChange(value);
  }, [handleDraftChange, value]);

  const commit = React.useCallback(() => {
    if (saving.current !== null) {
      return saving.current;
    }
    const version = revision.current;
    const markdown = draftRef.current;
    let write: unknown;
    try {
      write = onCommit?.(markdown);
    } catch {
      write = Promise.resolve(false);
    }
    const result = Promise.resolve(write)
      .then(
        (written) => {
          if (written === true) {
            confirmed.current = { revision: version, markdown };
          }
          return written === true;
        },
        () => false
      )
      .finally(() => {
        if (saving.current?.revision === version) {
          saving.current = null;
        }
      });
    const pending = { revision: version, markdown, result };
    saving.current = pending;
    return pending;
  }, [onCommit]);

  const handleCommit = React.useCallback(() => {
    if (!readOnly && draftRef.current !== value && !isSaving) {
      commit();
    }
  }, [commit, isSaving, readOnly, value]);

  React.useLayoutEffect(
    () =>
      registerDraftSave?.(async (signal) => {
        const version = revision.current;
        const markdown = draftRef.current;
        const pending = saving.current;
        const earlier = await pending?.result;
        signal.throwIfAborted();
        const committedValue = earlier === true ? pending?.markdown : value;
        if (markdown !== committedValue && markdown.trim() === "") {
          throw new Error(
            "The Text Editor draft is blank. Add text or discard the draft before updating."
          );
        }
        if (pending !== null && earlier !== true) {
          throw new Error(
            "Could not save the Text Editor draft. Check it and try again."
          );
        }
        if (
          readOnly ||
          markdown === committedValue ||
          confirmed.current?.revision === version
        ) {
          return;
        }
        if (
          revision.current !== version ||
          (await commit().result) !== true ||
          revision.current !== version
        ) {
          throw new Error(
            "Could not save the Text Editor draft. Check it and try again."
          );
        }
      }),
    [commit, readOnly, registerDraftSave, value]
  );

  const handleCloseOverlay = React.useCallback(() => {
    handleCommit();
    setExpanded(false);
  }, [handleCommit]);

  const handleBlur = React.useCallback(
    (event: React.FocusEvent<HTMLDivElement>) => {
      // While the field is popped, leaving it closes the pop, and the pop's
      // collapse commits (`onCollapse`). A blur here may also be the field
      // moving into the pop, which is not leaving it.
      if (expanded || poppedRef.current) {
        return;
      }
      const next = event.relatedTarget;
      if (
        next instanceof Element &&
        (event.currentTarget.contains(next) ||
          next.closest('[data-slot="text-editor-overlay"]') ||
          next.closest('[data-slot="inline-expand-pop"]'))
      ) {
        return;
      }
      handleCommit();
    },
    [expanded, handleCommit]
  );

  const {
    versions,
    selectedId,
    disabled: historyDisabled,
    onSelect,
    onDelete,
    deleteDisabled,
  } = history;

  const handleVersionSelect = React.useCallback(
    (id: Version["id"]) => {
      if (!dirty) {
        onSelect(id);
      }
    },
    [dirty, onSelect]
  );

  const showVersionPicker = selectedId !== null && versions.length > 0;
  const overlayTitle = naming?.name?.trim() || naming?.kind || title;
  const refreshDisabled = dirty || importControl.refreshDisabled;
  const refreshDisabledReason = dirty
    ? REFRESH_DISABLED_WHILE_DIRTY_REASON
    : importControl.refreshDisabledReason;
  const refreshTooltip = refreshDisabled
    ? refreshDisabledReason
    : "Import latest upstream version";
  const openFileControl =
    !readOnly && openFile
      ? { ...openFile, disabled: dirty || openFile.disabled }
      : undefined;

  const { resizer, cardRef } = useHoverResizer({
    maxHeight: TEXT_EDITOR_MAX_HEIGHT,
    maxWidth: TEXT_EDITOR_MAX_WIDTH,
    minHeight: TEXT_EDITOR_MIN_HEIGHT,
    minWidth: TEXT_EDITOR_MIN_WIDTH,
    onSizeChange,
    resizable: resizable && !readOnly,
  });

  return (
    <>
      <Node
        className={cn(
          "flex h-full max-h-160 min-h-60 w-full min-w-64 max-w-180 flex-col",
          className
        )}
        lifted={lifted}
        onBlur={handleBlur}
        ref={cardRef}
        state={state}
      >
        {resizer}
        <Node.Header className="relative">
          {chatOriginHandleId ? (
            <span
              className={cn(
                "absolute top-1/2 left-[-0.5px] grid -translate-x-1/2 -translate-y-1/2 place-items-center",
                NODE_SOCKET_SEAT_LAYER_CLASS,
                NODE_SOCKET_SEAT_CLASS
              )}
              data-slot="chat-origin-anchor"
            >
              <Handle
                aria-label="From chat"
                className="!top-0 !left-0 !h-full !min-h-0 !w-full !min-w-0 !translate-x-0 !translate-y-0 !transform-none border-0 bg-transparent opacity-0"
                id={chatOriginHandleId}
                isConnectable={false}
                position={Position.Left}
                type="target"
              />
              <NodeSocket shape="circle" side="left" subtype="text" />
            </span>
          ) : null}
          <Node.Status hint={hint} />
          {naming ? (
            <Node.Title {...naming} />
          ) : (
            <Node.Title>{title}</Node.Title>
          )}
          <Node.HeaderActions>{headerActions}</Node.HeaderActions>
        </Node.Header>
        <Node.Section className="min-h-0 flex-1">
          <Node.Row
            binding="inline"
            className="flex min-h-0 flex-1 flex-col"
            controlClassName="flex min-h-0 flex-1 flex-col"
            handleId={importControl.handleId}
            isConnectable={readOnly ? false : undefined}
            label="Import text"
            labelVisibility="sr-only"
            shape="circle"
            socketState={importControl.socketState}
            subtype="text"
          >
            <InlineExpand
              className="min-h-20 flex-1"
              disabled={readOnly}
              onCollapse={handleCommit}
              overlayOpen={expanded}
            >
              {({ popped }) => {
                poppedRef.current = popped;
                return expanded ? null : (
                  <>
                    <MarkdownEditor
                      ariaLabel="Markdown text"
                      autoFocus={spawnAutoFocusRef.current || popped}
                      className={cn(
                        "overflow-y-auto px-3 py-2 transition-[border-color,box-shadow] focus-within:border-ring/80",
                        popped
                          ? "nodrag nopan nowheel h-full min-h-0 border-0 bg-transparent shadow-none"
                          : "nodrag nowheel h-full min-h-0 flex-1 rounded-field border border-input/80 bg-transparent"
                      )}
                      cornerSpacer={
                        <div
                          aria-hidden="true"
                          className="nodrag sticky top-0 float-right -mr-2 h-8 w-9"
                          data-slot="editor-corner-spacer"
                        />
                      }
                      onChange={readOnly ? undefined : handleDraftChange}
                      onReady={(editor) => {
                        spawnAutoFocusRef.current = false;
                        onEditorReady?.(editor);
                        editor.on("selectionUpdate", () => {
                          caretRef.current = rememberTiptapCaret(editor);
                        });
                        const caret = caretRef.current;
                        if (popped && caret) {
                          applyTiptapCaret(editor, caret);
                          editor.commands.focus();
                        }
                        caretRef.current = rememberTiptapCaret(editor);
                      }}
                      placeholder="Write your prompt…"
                      readOnly={readOnly}
                      value={draft}
                      variant="compact"
                    />
                    <IconButton
                      className="nodrag absolute top-1 right-1 z-10 bg-glass-bg/92 text-muted-foreground"
                      icon={Maximize2}
                      label="Expand editor"
                      onClick={() => setExpanded(true)}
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
          </Node.Row>
          {children}
        </Node.Section>
        {state === "error" && errorMessage ? (
          <div className={cn("pb-2", NODE_BODY_PAD_X_CLASS)}>
            <Node.StatusPanel tone="warning">{errorMessage}</Node.StatusPanel>
          </div>
        ) : null}
        <Node.Footer className="justify-between">
          <div className="flex items-center gap-2">
            {selectedId !== null && versions.length > 0 ? (
              <VersionPicker
                deleteDisabled={deleteDisabled}
                disabled={historyDisabled || dirty}
                onChange={handleVersionSelect}
                onDelete={readOnly ? undefined : onDelete}
                value={selectedId}
                versions={versions}
              />
            ) : null}
            {!readOnly && importControl.refreshVisible ? (
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <IconButton
                      disabled={refreshDisabled}
                      icon={RefreshCw}
                      label="Refresh imported text"
                      onClick={importControl.onRefresh}
                      size="xs"
                      variant="ghost"
                    />
                  </TooltipTrigger>
                  <TooltipContent>{refreshTooltip}</TooltipContent>
                </Tooltip>
              </TooltipProvider>
            ) : null}
            {openFileControl ? <OpenFileButton {...openFileControl} /> : null}
          </div>
          {readOnly ? null : (
            <div className="flex items-center gap-2">
              {dirty ? (
                <Button onClick={handleDiscard} size="xs" variant="ghost">
                  Discard
                </Button>
              ) : null}
              <Button
                disabled={!dirty || isSaving}
                onClick={handleCommit}
                size="xs"
                variant="solid"
              >
                Save
              </Button>
            </div>
          )}
        </Node.Footer>
      </Node>
      <AnimatePresence>
        {expanded ? (
          <TextEditorOverlay
            dirty={dirty}
            draft={draft}
            history={history}
            importControl={importControl}
            isSaving={isSaving}
            key="overlay"
            onClose={handleCloseOverlay}
            onCommit={handleCommit}
            onDiscard={handleDiscard}
            onDraftChange={handleDraftChange}
            onEditorReady={onEditorReady}
            onVersionSelect={handleVersionSelect}
            openFile={openFileControl}
            readOnly={readOnly}
            refreshDisabled={refreshDisabled}
            refreshTooltip={refreshTooltip}
            showVersionPicker={showVersionPicker}
            title={overlayTitle}
          />
        ) : null}
      </AnimatePresence>
    </>
  );
}

import { Handle, Position } from "@xyflow/react";
