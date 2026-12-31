import type * as React from "react";
import { Node, type NodeNamingProps } from "@/components/NodeUI/Node/Node";
import {
  NODE_BODY_PAD_X_CLASS,
  NODE_SHELL_PAD_Y_CLASS,
} from "@/components/NodeUI/Node/Node.tokens";
import { Group, Trash2, Ungroup } from "@/icons";
import { cn } from "@/utils/cn";
import {
  GROUP_BORDER_RING_CLASS,
  GROUP_TITLE_BAND_CLASS,
} from "./NodeFrame.tokens";

type NodeFrameBaseProps = {
  /** The user's name for the group. Empty falls back to `kind`. */
  name: string;
  /** The kind title, shown when the group has no name of its own. */
  kind: string;
  memberCount: number;
  children?: React.ReactNode;
  /** A `GroupSocket`, drawn at the middle of the right edge, above the resizer. */
  socket?: React.ReactNode;
};

/** A saved group: a React Flow node that can be renamed, resized and ungrouped. */
export type NodeFrameFrameProps = NodeFrameBaseProps & {
  tone?: "frame";
  selected: boolean;
  /** True while a dragged node is over this frame and would join on release. */
  dropActive: boolean;
  onUngroup: () => void;
  onDelete: () => void;
  /** Existing node-name behavior, supplied by the flow node binding. */
  naming?: NodeNamingProps;
};

/**
 * The temporary group around a multi-node selection. Same geometry as a frame,
 * so Cmd+G changes only the paint. It exists only while its members are
 * selected, so it has no selected, drop or rename state.
 */
export type NodeFrameSelectionProps = NodeFrameBaseProps & {
  tone: "selection";
  onGroup?: () => void;
  onDelete: () => void;
};

export type NodeFrameProps = NodeFrameFrameProps | NodeFrameSelectionProps;

/**
 * The title band's insets are the card header's, so the name, the count and the
 * actions each sit 16px from both frame edges that meet at their corner — the
 * same rule that puts members at `GROUP_MEMBER_INSET_PX`. `items-start` keeps
 * the 28px actions on the name's line rather than centred against the caption
 * line below it, exactly as the card header does.
 */
const BAND_CLASS = cn(NODE_SHELL_PAD_Y_CLASS, NODE_BODY_PAD_X_CLASS);

/**
 * Band actions carry the frame's own hue instead of the card's neutral muted
 * ink, and their hover fill is the frame accent rather than `glass-inset-bg` —
 * the neutral one is nearly invisible against the frame's violet wash. The
 * border comes up with the fill so the control reads as a pressed key, which is
 * what the prototype's `hot` state does. Delete keeps the shared danger tint.
 *
 * Rename is deliberately absent: a frame is renamed exactly the way a card is,
 * through `Node.Title`'s own pencil and double-click, so the root also carries
 * the card's `group/node` name that reveals it on hover.
 */
const FRAME_ACTION_CLASS =
  "border border-transparent text-group-text hover:border-group-border hover:bg-group-fill-raised hover:text-group-text";
/** The same key-press treatment in the temporary group's quieter tokens. */
const SELECTION_ACTION_CLASS =
  "border border-transparent text-selection-text hover:border-selection-border hover:bg-selection-fill-raised hover:text-selection-text";

/**
 * The group frame: fill, edge, and title band. Purely presentational — it knows
 * nothing about React Flow, membership, or persistence.
 *
 * In the frame tone the root is `pointer-events-none` on purpose. React Flow
 * wraps a custom node in its own `.react-flow__node` div, and that wrapper is
 * the hit target; a frame that accepts pointer events across its whole box
 * would swallow clicks on its own members and the pane double-click that opens
 * the node picker. The band and the inward ring take pointer events back.
 *
 * The selection tone is not a node, so nothing wraps it: its root takes
 * pointer events itself, and a press anywhere on the box moves the selection,
 * as a press anywhere on a frame moves the frame. Its members paint above the
 * box, so they keep their own clicks.
 *
 * No shadow: canvas chrome sits on one elevation plane and the cards inside
 * keep the only drop shadow in the stack.
 */
export function NodeFrame(props: NodeFrameProps) {
  const isSelection = props.tone === "selection";
  const selected = props.tone === "selection" ? false : props.selected;
  const dropActive = props.tone === "selection" ? false : props.dropActive;
  const naming = props.tone === "selection" ? undefined : props.naming;

  return (
    <div
      className={cn(
        "group/frame group/node relative h-full w-full rounded-node border",
        isSelection
          ? "pointer-events-auto cursor-grab border-selection-border border-dotted bg-selection-bg active:cursor-grabbing"
          : cn(
              "pointer-events-none bg-group-bg",
              selected ? "border-group-border-strong" : "border-group-border",
              dropActive && "border-group-border-strong border-dashed"
            )
      )}
      data-drop={dropActive ? "true" : "false"}
      data-slot="node-frame"
      data-state={selected ? "selected" : "idle"}
      data-tone={isSelection ? "selection" : "frame"}
    >
      {/* The move-grab ring, seated inside the resizer's edge strips so the
          two never compete for the same pixel — see `GROUP_BORDER_RING_PX`. */}
      {isSelection ? null : (
        <span
          aria-hidden
          className={cn(
            "pointer-events-auto absolute rounded-[calc(var(--radius-node)-0.5rem)] border-transparent",
            GROUP_BORDER_RING_CLASS
          )}
          data-testid="node-frame-ring"
        />
      )}

      <div
        className={cn(
          "pointer-events-auto absolute inset-x-0 top-0 flex items-start gap-2",
          GROUP_TITLE_BAND_CLASS,
          BAND_CLASS
        )}
        data-testid="node-frame-band"
      >
        {naming ? (
          <Node.Title
            {...naming}
            // Only the ink is restyled. The block itself — sizes, the caption
            // line, the reserved pencil slot, the two-line height that does not
            // move when the name changes — is the card's, unchanged, because
            // renaming a frame is renaming a node.
            className={cn(
              "max-w-72 flex-none",
              "[&_[data-slot='node-action']]:text-group-text [&_h3]:text-group-text",
              "[&_[data-testid='node-title-kind']]:text-group-text/70"
            )}
            kind={props.kind}
            name={props.name}
          />
        ) : (
          <span
            className={cn(
              "min-w-0 max-w-72 truncate font-semibold text-sm leading-5 tracking-[-0.01em]",
              isSelection ? "text-selection-text" : "text-group-text"
            )}
          >
            {props.name === "" ? props.kind : props.name}
          </span>
        )}
        {/* `nodrag`/`nopan` so pressing an action does not start dragging the
            frame out from under the pointer. The cluster rests dimmed — a frame
            is ground, and three lit controls on every frame read as a toolbar —
            and it does not fade in or out: nothing on a frame animates. The
            selection tone adds `nokey` as a safeguard: the overlay renders
            through a portal outside React Flow's pane, so the pane's
            Shift-marquee handler does not see these presses today. */}
        <Node.HeaderActions
          className={cn(
            "nodrag nopan gap-1.5 opacity-70",
            isSelection ? "nokey text-selection-text" : "text-group-text"
          )}
        >
          {/* How many nodes travel with the frame — the one fact the band can
              state that the canvas cannot, since members overlap and a frame
              can run past the viewport. It sits inside the action cluster, not
              beside it: two siblings each carrying `ml-auto` split the free
              space between them, which parked the count in the middle of the
              band. */}
          <span
            className={cn(
              "shrink-0 rounded-full px-1.5 py-px font-mono text-[0.625rem] tabular-nums",
              isSelection
                ? "bg-selection-fill-raised text-selection-text"
                : "bg-group-fill-raised text-group-text"
            )}
          >
            {props.memberCount}
          </span>
          {props.tone === "selection" ? (
            <>
              <Node.Action
                aria-label="Group selection"
                className={SELECTION_ACTION_CLASS}
                disabled={props.onGroup === undefined}
                onClick={props.onGroup}
                title={
                  props.onGroup
                    ? undefined
                    : "Creating groups is unavailable here"
                }
              >
                <Group aria-hidden />
              </Node.Action>
              <Node.Action
                aria-label="Delete selection"
                className="border border-transparent text-selection-text"
                onClick={props.onDelete}
                tone="danger"
              >
                <Trash2 aria-hidden />
              </Node.Action>
            </>
          ) : (
            <>
              <Node.Action
                aria-label="Ungroup"
                className={FRAME_ACTION_CLASS}
                onClick={props.onUngroup}
              >
                <Ungroup aria-hidden />
              </Node.Action>
              <Node.Action
                aria-label="Delete group and nodes"
                className="border border-transparent text-group-text"
                onClick={props.onDelete}
                tone="danger"
              >
                <Trash2 aria-hidden />
              </Node.Action>
            </>
          )}
        </Node.HeaderActions>
      </div>

      {props.children}
      {props.socket}
    </div>
  );
}
