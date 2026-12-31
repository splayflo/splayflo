import type { Editor } from "@tiptap/core";
import type * as React from "react";
import type { Version } from "../../../VersionPicker";
import type { NodeNamingProps, NodeState } from "../../Node";
import type { NodeSocketState } from "../../NodeSocket";

export type TextEditorNodeSize = {
  width: number;
  height: number;
};

export type TextEditorNodeHistoryProps = {
  versions: Version[];
  selectedId: Version["id"] | null;
  disabled: boolean;
  onSelect: (id: Version["id"]) => void;
  /** When set, the picker's popover offers deleting the selected version. */
  onDelete?: (id: Version["id"]) => void;
  /** Disables the delete row without disabling the picker. */
  deleteDisabled?: boolean;
};

export type TextEditorNodeImportProps = {
  handleId: string;
  socketState?: NodeSocketState;
  refreshVisible: boolean;
  refreshDisabled: boolean;
  refreshDisabledReason: string;
  onRefresh?: () => void;
};

export type TextEditorNodeOpenFileProps = {
  /** `accept` for the file dialog. A hint only; `onFile` checks the file. */
  accept: string;
  disabled: boolean;
  disabledReason?: string;
  onFile: (file: File) => void;
};

export type TextEditorNodeProps = {
  title: string;
  /** Passive provenance anchor, separate from Import text. */
  chatOriginHandleId?: string;
  naming?: NodeNamingProps;
  hint?: string;
  value: string;
  history: TextEditorNodeHistoryProps;
  importControl: TextEditorNodeImportProps;
  /** Footer control that loads a text file as a new version. */
  openFile?: TextEditorNodeOpenFileProps;
  isSaving?: boolean;
  state?: NodeState;
  errorMessage?: string;
  readOnly?: boolean;
  lifted?: boolean;
  resizable?: boolean;
  /** Focus the editor as soon as it mounts (a freshly created node). */
  autoFocus?: boolean;
  onSizeChange?: (size: TextEditorNodeSize) => void;
  onCommit?:
    | ((markdown: string) => void)
    | ((markdown: string) => Promise<boolean>);
  /** Keeps the draft and its in-flight commit available outside modal lifetime. */
  registerDraftSave?: (
    save: (signal: AbortSignal) => Promise<void>
  ) => () => void;
  onDirtyChange?: (dirty: boolean) => void;
  onEditorReady?: (editor: Editor) => void;
  headerActions?: React.ReactNode;
  /** App-wired output row(s) (e.g. `Node.OutputRow` for the Markdown output). */
  children?: React.ReactNode;
  className?: string;
};
