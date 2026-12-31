import { type IsValidConnection, Position } from "@xyflow/react";
import * as React from "react";
import { cn } from "@/utils/cn";
import type { NodeSocketState } from "../NodeSocket";
import { NodeSocket, type NodeSocketModality } from "../NodeSocket";
import {
  NODE_SOCKET_RIM_LEFT_CLASS,
  NODE_SOCKET_RIM_RIGHT_CLASS,
  NODE_SOCKET_SEAT_CLASS,
  NODE_SOCKET_SEAT_LAYER_CLASS,
  SINGLE_LINE_CONTROL_PX,
} from "./Node.tokens";
import type { NodeRowBinding } from "./Node.types";
import {
  ConnectionLine,
  ConnectionOverlayContext,
} from "./NodeConnectionOverlay";
import { NodeFaninList, type NodeRowFaninInput } from "./NodeFaninList";
import { NodeHandle } from "./NodeHandle";

/** An output socket seated on the row's right edge, level with its input:
 *  what the row takes in passes straight through. On a row with no input
 *  (`handleId` absent) it is the output of the node's own value, on that
 *  value's row. */
export type NodeRowPassThrough = NodeSocketModality & {
  /** React Flow handle id of the output. */
  handleId: string;
  /** The output's accessible name; "<label> passed on" when absent. */
  label?: string;
  isConnectable?: boolean;
  isValidConnection?: IsValidConnection;
  socketState?: NodeSocketState;
};

export type NodeRowProps = NodeSocketModality & {
  /** Field label, rendered above the control. Never carries the socket. */
  label: string;
  /** React Flow handle id. Wires connect to this. Absent, the row has no
   *  input socket: it shows a value the node holds itself (3D Object's file). */
  handleId?: string;
  /** inline = child control is the source; wired = chip; fanin = multi-wire count, no control. */
  binding: NodeRowBinding;
  /** The editable control (slot). Rendered only when binding=inline. */
  children?: React.ReactNode;
  /** Resolved upstream value shown in the wired chip (binding=wired). */
  wiredValue?: string;
  /** Number of wires landing here (binding=fanin). */
  wiredCount?: number;
  faninSummary?: string;
  /** Live wires landing here (binding=fanin), in rank order. */
  faninInputs?: readonly NodeRowFaninInput[];
  /** Reorder handler for the fan-in list. 1-based ranks. */
  onFaninReorder?: (from: number, to: number) => void;
  /** Detach handler for the fan-in list. Deleting a wire is permanent. */
  onFaninDetach?: (edgeId: string) => void;
  /** A run is in flight: the fan-in controls render, disabled. */
  faninLocked?: boolean;
  /** A control at the right end of the fan-in header, after the summary. */
  faninHeaderAction?: React.ReactNode;
  /** Help copy shown under a fan-in row when wiredCount is 0. */
  emptyHint?: string;
  /** Filled socket = required-and-empty; hollow = optional. */
  required?: boolean;
  /** Whether the handle accepts new connections. */
  isConnectable?: boolean;
  /** React Flow connection validator. */
  isValidConnection?: IsValidConnection;
  /** Transient socket state (motion lives on the socket, not the node). */
  socketState?: NodeSocketState;
  /** Label visibility: visible (above control) or sr-only (accessibility tree only). */
  labelVisibility?: "visible" | "sr-only";
  className?: string;
  /** Layout classes for the control wrapper around the inline child. */
  controlClassName?: string;
  /** An output on the row's right edge that passes the input on. */
  passThrough?: NodeRowPassThrough;
};

/** The mirror of the input seat on the right rim, at the same height. Outputs
 *  are always present, so the socket is always filled. */
function PassThroughSocket({
  label,
  passThrough: {
    handleId,
    label: outputLabel,
    isConnectable,
    isValidConnection,
    socketState,
    ...modality
  },
}: {
  label: string;
  passThrough: NodeRowPassThrough;
}) {
  return (
    <span
      className={cn(
        "absolute grid translate-x-1/2 -translate-y-1/2 place-items-center",
        NODE_SOCKET_SEAT_LAYER_CLASS,
        NODE_SOCKET_RIM_RIGHT_CLASS,
        NODE_SOCKET_SEAT_CLASS
      )}
      data-slot="node-row-pass-through-socket"
      style={{ top: SINGLE_LINE_CONTROL_PX / 2 }}
    >
      <NodeHandle
        aria-label={outputLabel ?? `${label} passed on`}
        className="!top-0 !right-0 !h-full !min-h-0 !w-full !min-w-0 !translate-x-0 !translate-y-0 !transform-none border-0 bg-transparent opacity-0"
        id={handleId}
        isConnectable={isConnectable}
        isValidConnection={isValidConnection}
        label={`Connect ${outputLabel ?? label} output`}
        position={Position.Right}
        type="source"
      />
      <NodeSocket {...modality} required side="right" state={socketState} />
    </span>
  );
}

export function NodeRow({
  label,
  handleId,
  binding,
  children,
  wiredValue,
  wiredCount,
  faninSummary,
  faninInputs,
  onFaninReorder,
  onFaninDetach,
  faninLocked,
  faninHeaderAction,
  emptyHint,
  required,
  isConnectable,
  isValidConnection,
  socketState,
  labelVisibility = "visible",
  className,
  controlClassName,
  passThrough,
  ...modality
}: NodeRowProps) {
  const overlay = React.useContext(ConnectionOverlayContext);
  const isFanin = binding === "fanin";
  const ownValue =
    binding === "inline" &&
    handleId === undefined &&
    passThrough &&
    overlay?.outputValue !== undefined;
  return (
    <div className={cn("relative", className)} data-slot="node-row">
      {isFanin || ownValue || (overlay && binding === "wired") ? null : (
        <p
          className={cn(
            "mb-1.5 text-meta text-muted-foreground",
            labelVisibility === "sr-only" && "sr-only"
          )}
        >
          {label}
        </p>
      )}
      <div
        className={cn("relative", controlClassName)}
        data-slot="node-row-control"
      >
        {/* Socket Y = control top + single-line ÷ 2. The wrapper is a fixed
            interaction box whose center sits on the card's visible border ink
            (pulled out of the body padding via the negative left + translate).
            The Handle fills the larger box, giving the visible socket a
            generous drag/hit area. */}
        {handleId === undefined ? null : (
          <span
            className={cn(
              "absolute grid -translate-x-1/2 -translate-y-1/2 place-items-center",
              NODE_SOCKET_SEAT_LAYER_CLASS,
              NODE_SOCKET_RIM_LEFT_CLASS,
              NODE_SOCKET_SEAT_CLASS
            )}
            data-slot="node-row-socket"
            data-socket-anchor="control"
            style={{ top: SINGLE_LINE_CONTROL_PX / 2 }}
            title={labelVisibility === "sr-only" ? label : undefined}
          >
            <NodeHandle
              aria-description={
                overlay?.reveal === "inputs" ? wiredValue : undefined
              }
              aria-label={label}
              className="!top-0 !left-0 !h-full !min-h-0 !w-full !min-w-0 !translate-x-0 !translate-y-0 !transform-none border-0 bg-transparent opacity-0"
              id={handleId}
              isConnectable={isConnectable}
              isValidConnection={isValidConnection}
              label={`Connect ${label} input`}
              position={Position.Left}
              tabIndex={overlay?.reveal === "inputs" ? 0 : undefined}
              type="target"
            />
            <NodeSocket
              {...modality}
              multi={isFanin}
              required={required}
              side="left"
              state={socketState}
            />
          </span>
        )}
        {passThrough ? (
          <PassThroughSocket label={label} passThrough={passThrough} />
        ) : null}

        {binding === "wired" && overlay ? (
          <ConnectionLine
            details={overlay.details}
            label={label}
            value={wiredValue ?? "Awaiting upstream value"}
          />
        ) : null}
        {binding === "wired" && !overlay ? (
          <div
            className="flex h-(--node-row-line) w-full items-center rounded-field border border-glass-inset-border border-dashed bg-glass-inset-bg/60 px-3 py-1.5 text-left text-muted-foreground text-xs italic group-data-[surface=solid]/node:border-border group-data-[surface=solid]/node:bg-transparent"
            data-slot="node-row-wired"
          >
            <span className="min-w-0 truncate" title={wiredValue}>
              {wiredValue ?? "Awaiting upstream value"}
            </span>
          </div>
        ) : null}

        {ownValue ? (
          <ConnectionLine
            details={overlay.details}
            label={passThrough.label ?? label}
            output
            value={overlay.outputValue}
          />
        ) : null}
        {binding === "inline" && !ownValue ? children : null}

        {isFanin ? (
          <>
            <div className="flex h-(--node-row-line) items-center justify-between gap-2">
              <span className="text-meta text-muted-foreground">{label}</span>
              <span className="flex items-center gap-2">
                {faninSummary || (faninInputs?.length ?? 0) === 0 ? (
                  <span className="text-muted-foreground text-xs">
                    {faninSummary ?? `${wiredCount ?? 0} wired`}
                  </span>
                ) : null}
                {faninHeaderAction}
              </span>
            </div>
            {faninInputs && faninInputs.length > 0 ? (
              <NodeFaninList
                inputs={faninInputs}
                locked={faninLocked}
                onDetach={onFaninDetach}
                onReorder={onFaninReorder}
              />
            ) : null}
            {(faninInputs?.length ?? wiredCount ?? 0) === 0 && emptyHint ? (
              <p className="text-muted-foreground text-xs">{emptyHint}</p>
            ) : null}
          </>
        ) : null}
      </div>
    </div>
  );
}
