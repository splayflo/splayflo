import type * as React from "react";
import { NODE_SOCKET_SEAT_CLASS } from "@/components/NodeUI/Node/Node.tokens";
import { NodeSocket } from "@/components/NodeUI/NodeSocket/NodeSocket";
import { cn } from "@/utils/cn";
import { GROUP_SOCKET_RIM_CLASS } from "./NodeFrame.tokens";

export type GroupSocketProps = {
  state: "idle" | "active";
  /** False for a reader: the socket shows but a press does nothing. */
  interactive: boolean;
  onPointerDown: (event: React.PointerEvent<HTMLElement>) => void;
  /** From `useGroupWireDrag`: tells the drag when this element leaves the page. */
  socketRef: (element: HTMLElement | null) => void;
};

/**
 * The one output socket of a group box. Pressing it starts a group drag that
 * connects every member that fits the socket it is dropped on.
 *
 * Not a React Flow `Handle`: the temporary group is not a node. It stops the
 * press and the click from bubbling, because on a frame the click after a
 * release would reach the node wrapper, which selects the frame and clears the
 * selection. `nokey` matters on the frame, which renders inside React Flow's
 * pane: with Shift held the pane starts a marquee for any press outside
 * `.nokey`. The frame root and the overlay layer ignore pointer events, and
 * pointer-events is inherited, so the seat takes them back.
 *
 * Artwork is the LLM data input's shape — polymorphic hexagon, multi — drawn
 * filled (`required`), as every output is, so it does not read as an input.
 */
export function GroupSocket({
  state,
  interactive,
  onPointerDown,
  socketRef,
}: GroupSocketProps) {
  return (
    <button
      aria-label="Connect group members"
      className={cn(
        "nodrag nopan nokey pointer-events-auto absolute top-1/2 z-10 flex translate-x-1/2 -translate-y-1/2 touch-none items-center justify-center border-0 bg-transparent p-0",
        GROUP_SOCKET_RIM_CLASS,
        NODE_SOCKET_SEAT_CLASS,
        interactive ? "cursor-crosshair" : "cursor-default"
      )}
      data-slot="group-socket"
      data-state={state}
      onClick={(event) => {
        event.stopPropagation();
      }}
      // A held finger makes Chrome open a context menu, which cancels the
      // pointer (pointercancel) and would end the drag.
      onContextMenu={(event) => {
        event.preventDefault();
      }}
      onPointerDown={(event) => {
        event.stopPropagation();
        if (interactive) {
          onPointerDown(event);
        }
      }}
      ref={socketRef}
      tabIndex={-1}
      type="button"
    >
      <span aria-hidden>
        <NodeSocket
          multi
          required
          shape="hexagon"
          side="right"
          state={state}
          subtype="polymorphic"
        />
      </span>
    </button>
  );
}
