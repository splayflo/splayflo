import type { Editor } from "@tiptap/core";
import type { ReactNode } from "react";
import type * as Y from "yjs";

import type { PromptReferenceControls } from "./referenceMentions/PromptReferenceContext";

export type MarkdownEditorVariant = "compact" | "full";

/**
 * A prompt's Yjs text and its own undo history (Yjs editor model spec §5,
 * "The editor binding"). UIKit knows fragments and callbacks, not canvases.
 */
export type PromptEditorBinding = {
  fragment: Y.XmlFragment;
  undo: () => void;
  redo: () => void;
  canUndo: () => boolean;
  canRedo: () => boolean;
  /** Calls `listener` whenever `canUndo` or `canRedo` may have changed; returns an unsubscribe. */
  subscribe: (listener: () => void) => () => void;
};

export type MarkdownEditorProps = {
  /** The Markdown shown. With a `binding`, only what a field that fails to bind shows, read-only. */
  value: string;
  /**
   * Edits the prompt's Yjs text instead of `value`: the editor writes no
   * `onChange`, keeps no undo of its own, and adds no trailing paragraph.
   */
  binding?: PromptEditorBinding;
  referenceMentions?: PromptReferenceControls;
  onChange?: (markdown: string) => void;
  onReady?: (editor: Editor) => void;
  variant?: MarkdownEditorVariant;
  readOnly?: boolean;
  placeholder?: string;
  autoFocus?: boolean;
  ariaLabel?: string;
  className?: string;
  /**
   * In-flow corner reservation (e.g. an empty floated spacer the size of the
   * maximize button plus its wrap gap), rendered first inside the scroll
   * container so text line boxes wrap around the overlaid corner control
   * instead of sliding underneath it. The control itself stays absolutely
   * positioned at the field corner, outside this scroll container.
   */
  cornerSpacer?: ReactNode;
};
