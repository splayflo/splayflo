import type { Editor } from "@tiptap/core";
import { RefreshCw } from "@/icons";
import { Button } from "../../../Button";
import { IconButton } from "../../../Button/IconButton";
import { EditorOverlay } from "../../../EditorOverlay";
import { MarkdownEditor } from "../../../MarkdownEditor";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "../../../Tooltip";
import type { Version } from "../../../VersionPicker";
import { VersionPicker } from "../../../VersionPicker";
import { OpenFileButton } from "./OpenFileButton";
import type {
  TextEditorNodeHistoryProps,
  TextEditorNodeImportProps,
  TextEditorNodeOpenFileProps,
} from "./TextEditorNode.types";

type TextEditorOverlayProps = {
  title: string;
  draft: string;
  dirty: boolean;
  isSaving?: boolean;
  readOnly?: boolean;
  history: TextEditorNodeHistoryProps;
  importControl: TextEditorNodeImportProps;
  /** Already folded with the dirty rule by the node. */
  openFile?: TextEditorNodeOpenFileProps;
  showVersionPicker: boolean;
  onVersionSelect: (id: Version["id"]) => void;
  refreshDisabled: boolean;
  onDraftChange: (markdown: string) => void;
  onCommit: () => void;
  onDiscard: () => void;
  onClose: () => void;
  onEditorReady?: (editor: Editor) => void;
  refreshTooltip: string;
};

export function TextEditorOverlay({
  title,
  draft,
  dirty,
  isSaving = false,
  readOnly = false,
  history,
  importControl,
  openFile,
  showVersionPicker,
  onVersionSelect,
  refreshDisabled,
  onDraftChange,
  onCommit,
  onDiscard,
  onClose,
  onEditorReady,
  refreshTooltip,
}: TextEditorOverlayProps) {
  const {
    versions,
    selectedId,
    disabled: historyDisabled,
    onDelete,
    deleteDisabled,
  } = history;

  return (
    <EditorOverlay
      dataSlot="text-editor-overlay"
      footer={
        <>
          <div className="flex items-center gap-2">
            {showVersionPicker && selectedId !== null ? (
              <VersionPicker
                deleteDisabled={deleteDisabled}
                disabled={historyDisabled || dirty}
                onChange={onVersionSelect}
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
            {!readOnly && openFile ? <OpenFileButton {...openFile} /> : null}
          </div>
          {readOnly ? null : (
            <div className="flex items-center gap-2">
              {dirty ? (
                <Button onClick={onDiscard} size="xs" variant="ghost">
                  Discard
                </Button>
              ) : null}
              <Button
                disabled={!dirty || isSaving}
                onClick={onCommit}
                size="xs"
                variant="solid"
              >
                Save
              </Button>
            </div>
          )}
        </>
      }
      onClose={onClose}
      title={title}
    >
      <MarkdownEditor
        autoFocus
        className="h-full"
        onChange={readOnly ? undefined : onDraftChange}
        onReady={onEditorReady}
        placeholder="Write your prompt…"
        readOnly={readOnly}
        value={draft}
        variant="full"
      />
    </EditorOverlay>
  );
}
