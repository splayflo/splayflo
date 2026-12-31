import { motion } from "motion/react";
import * as React from "react";
import { Node } from "@/components/NodeUI/Node/Node";
import { NODE_SHELL_CONTROL_PX } from "@/components/NodeUI/Node/Node.tokens";
import { NodeAction } from "@/components/NodeUI/Node/NodeAction";
import { Trash2 } from "@/icons";
import { MOTION_SPRING } from "@/motion";
import { cn } from "@/utils/cn";
import type { CanvasDrawerItemData } from "./CanvasDrawer.types";

const MotionNodeAction = motion.create(NodeAction);

/** `NODE_SHELL_CONTROL_PX`: the trash rests as the shell-control square. */
const ICON_WIDTH = NODE_SHELL_CONTROL_PX;

type CanvasDrawerItemProps = {
  canvas: CanvasDrawerItemData;
  isActive: boolean;
  onSelect: (id: string) => void;
  onRename?: (id: string, name: string) => void;
  onDelete?: (id: string) => void;
  /** Opens the rename field when the row mounts or this turns on. */
  startsRenaming: boolean;
};

/**
 * A canvas is renamed the way a node is, through `Node.Title`'s pencil, seeded
 * field and keys hint, so the row carries the card's `group/node` name that
 * reveals the pencil on hover.
 *
 * Selecting is a button stretched under the row. The title sits above it but
 * lets presses through to it, except on the pencil and the open field, so a
 * click anywhere on the name opens the canvas. That also means a double-click
 * on the name opens the canvas rather than the editor: the first click has
 * already navigated away, and the pencil is the way in.
 */
export function CanvasDrawerItem({
  canvas,
  isActive,
  onSelect,
  onRename,
  onDelete,
  startsRenaming,
}: CanvasDrawerItemProps) {
  const [isEditing, setIsEditing] = React.useState(startsRenaming);
  const showRenameField = onRename !== undefined && isEditing;
  const [isConfirmingDelete, setIsConfirmingDelete] = React.useState(false);
  // Outlives `isConfirmingDelete` until the button has shrunk back: motion
  // measures the width it shrinks from off the content, and the icon alone
  // would start the shrink from 14px instead of the label's width.
  const [showsConfirmLabel, setShowsConfirmLabel] = React.useState(false);

  React.useEffect(() => {
    if (startsRenaming) {
      setIsEditing(true);
    }
  }, [startsRenaming]);

  function commitRename(nextName: string) {
    if (nextName && nextName !== canvas.name) {
      onRename?.(canvas.id, nextName);
    }
  }

  return (
    <div
      className={cn(
        "group/node relative flex items-start gap-2 rounded-xl px-2.5 py-2 transition-colors",
        isActive
          ? "text-foreground"
          : "text-muted-foreground hover:text-foreground"
      )}
    >
      <button
        aria-current={isActive ? "true" : undefined}
        aria-label={canvas.name}
        className={cn(
          "absolute inset-0 rounded-xl transition-colors",
          isActive ? "bg-accent/15" : "group-hover/node:bg-accent/10"
        )}
        onClick={() => onSelect(canvas.id)}
        type="button"
      />

      <Node.Title
        caption={
          <>
            {canvas.nodeCount === undefined ? null : (
              <>
                <span>{canvas.nodeCount} nodes</span>
                <span aria-hidden="true"> · </span>
              </>
            )}
            <span>{canvas.updatedAtLabel}</span>
          </>
        }
        className={cn(
          "relative",
          !showRenameField &&
            "pointer-events-none [&_[data-slot='node-action']]:pointer-events-auto"
        )}
        fieldLabel="Canvas name"
        isEditing={showRenameField}
        name={canvas.name}
        onCommit={onRename ? commitRename : undefined}
        onIsEditingChange={onRename ? setIsEditing : undefined}
        renameLabel="Rename canvas"
      />

      {onDelete ? (
        <Node.HeaderActions className="relative">
          {/* One button morphs between the trash and the confirm. Swapping in
            a second button dropped the hovered trash's danger fill for a frame
            and faded it back, which read as a flash. The confirm holds that
            fill, and its width grows from the icon square to fit the label;
            the label is clipped while it grows. */}
          <MotionNodeAction
            animate={{ width: isConfirmingDelete ? "auto" : ICON_WIDTH }}
            aria-label={isConfirmingDelete ? undefined : "Delete canvas"}
            className={cn(
              "overflow-hidden transition-[color,background-color,opacity]",
              showsConfirmLabel && "justify-start px-2 font-medium text-xs",
              isConfirmingDelete
                ? "bg-badge-danger-bg text-badge-danger-text"
                : "opacity-0 focus-visible:opacity-100 group-hover/node:opacity-100"
            )}
            initial={false}
            onAnimationComplete={() => {
              if (!isConfirmingDelete) {
                setShowsConfirmLabel(false);
              }
            }}
            onBlur={() => setIsConfirmingDelete(false)}
            onClick={(event) => {
              if (isConfirmingDelete) {
                onDelete(canvas.id);
                return;
              }
              // Focus explicitly: Safari does not focus a clicked button, and
              // leaving the focused confirm is what cancels it.
              event.currentTarget.focus();
              setIsConfirmingDelete(true);
              setShowsConfirmLabel(true);
            }}
            tone="danger"
            transition={MOTION_SPRING.settle}
          >
            {showsConfirmLabel ? (
              <span className="whitespace-nowrap">Confirm delete</span>
            ) : (
              <Trash2 aria-hidden />
            )}
          </MotionNodeAction>
        </Node.HeaderActions>
      ) : null}
    </div>
  );
}
