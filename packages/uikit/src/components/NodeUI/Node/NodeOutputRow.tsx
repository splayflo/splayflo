import { type IsValidConnection, Position } from "@xyflow/react";
import { type ReactNode, useContext } from "react";
import { cn } from "@/utils/cn";
import type { NodeSocketState } from "../NodeSocket";
import { NodeSocket, type NodeSocketModality } from "../NodeSocket";
import {
  NODE_SOCKET_RIM_RIGHT_CLASS,
  NODE_SOCKET_SEAT_CLASS,
  NODE_SOCKET_SEAT_LAYER_CLASS,
} from "./Node.tokens";
import {
  ConnectionLine,
  ConnectionOverlayContext,
} from "./NodeConnectionOverlay";
import { NodeHandle } from "./NodeHandle";

export type NodeOutputRowProps = NodeSocketModality & {
  label: string;
  /** Compact content at the left of the row, independent of the socket. */
  leading?: ReactNode;
  /** Short type hint shown after the label, e.g. "number", "JSON". */
  typeHint?: string;
  /** React Flow handle id. */
  handleId: string;
  isConnectable?: boolean;
  isValidConnection?: IsValidConnection;
  socketState?: NodeSocketState;
  className?: string;
};

export function NodeOutputRow({
  label,
  leading,
  typeHint,
  handleId,
  isConnectable,
  isValidConnection,
  socketState,
  className,
  ...modality
}: NodeOutputRowProps) {
  const overlay = useContext(ConnectionOverlayContext);
  return (
    <div
      className={cn(
        "relative flex min-h-(--node-row-line) items-center justify-end gap-2",
        className
      )}
      data-slot="node-output-row"
    >
      {overlay ? (
        <ConnectionLine
          details={overlay.details}
          label={label}
          output
          value={overlay.outputValue}
        />
      ) : (
        <>
          {leading == null ? null : (
            <div className="absolute top-1/2 left-0 -translate-y-1/2">
              {leading}
            </div>
          )}
          <span className="text-foreground text-xs">{label}</span>
          {typeHint &&
          typeHint.trim().toLowerCase() !== label.trim().toLowerCase() ? (
            <span className="text-meta text-muted-foreground">
              {`· ${typeHint}`}
            </span>
          ) : null}
        </>
      )}
      {/* Fixed interaction box whose center sits on the card's visible border
          ink — the exact mirror of the input seat. The Handle fills the box,
          giving the smaller visible socket a generous drag/hit area. Outputs are
          always present, so the socket is always filled. */}
      <span
        className={cn(
          "absolute top-1/2 grid translate-x-1/2 -translate-y-1/2 place-items-center",
          NODE_SOCKET_SEAT_LAYER_CLASS,
          NODE_SOCKET_RIM_RIGHT_CLASS,
          NODE_SOCKET_SEAT_CLASS
        )}
        data-slot="node-output-socket"
      >
        <NodeHandle
          className="!top-0 !right-0 !h-full !min-h-0 !w-full !min-w-0 !translate-x-0 !translate-y-0 !transform-none border-0 bg-transparent opacity-0"
          id={handleId}
          isConnectable={isConnectable}
          isValidConnection={isValidConnection}
          label={`Connect ${label} output`}
          position={Position.Right}
          type="source"
        />
        <NodeSocket {...modality} required side="right" state={socketState} />
      </span>
    </div>
  );
}
