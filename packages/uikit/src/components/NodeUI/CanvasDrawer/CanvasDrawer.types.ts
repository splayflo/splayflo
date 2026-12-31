import type { ReactNode } from "react";

export type CanvasDrawerItemData = {
  id: string;
  name: string;
  /** Absent when the count is not known yet: a canvas not saved since counts were kept. */
  nodeCount?: number;
  updatedAtLabel: string;
};

export type CanvasDrawerProps = {
  canvases: CanvasDrawerItemData[];
  activeId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (id: string) => void;
  onCreate?: () => void;
  onRename?: (id: string, name: string) => void;
  onDelete?: (id: string) => void;
  /** The canvas whose row opens its rename field, such as one just created. */
  renamingId?: string | null;
  /** Rendered below the canvas list, inside the scrolling area; the drawer adds no motion to it. */
  footer?: ReactNode;
};

export type CanvasEdgeTabProps = {
  label: string;
  onClick: () => void;
};
