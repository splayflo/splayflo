import { Handle, Position } from "@xyflow/react";
import { Node } from "@/components/NodeUI/Node";
import {
  NODE_SOCKET_RIM_RIGHT_CLASS,
  NODE_SOCKET_SEAT_CLASS,
  NODE_SOCKET_SEAT_LAYER_CLASS,
} from "@/components/NodeUI/Node/Node.tokens";
import { NodeSocket } from "@/components/NodeUI/NodeSocket";
import { cn } from "@/utils/cn";
import type { ChatNodeCardProps } from "./ChatNodeCard.types";

function messageCountText(count: number): string {
  return `${count} ${count === 1 ? "message" : "messages"}`;
}

/**
 * The chat on the canvas: its two inputs, which model it talks to, how long the
 * conversation is, and the prompts it has written. The conversation itself is
 * in the docked panel. Each prompt row has its own text output socket.
 */
export function ChatNodeCard({
  title,
  modelName,
  messageCount,
  prompts,
  promptsConnectable = true,
  sequenceHandleId,
  inputsRow,
  contextRow,
  headerActions,
  lifted,
  active = false,
  state,
}: ChatNodeCardProps) {
  // With no footer, the last section needs the full 16px corner inset.
  const hasPrompts = prompts.length > 0;
  return (
    <Node active={active} className="w-72" lifted={lifted} state={state}>
      <Node.Header>
        <Node.Status />
        <Node.Title>{title}</Node.Title>
        <Node.HeaderActions>{headerActions}</Node.HeaderActions>
      </Node.Header>
      <Node.Section>
        {inputsRow}
        {contextRow}
      </Node.Section>
      <Node.Section className={cn(!(hasPrompts || sequenceHandleId) && "pb-4")}>
        <div className="flex items-baseline justify-between gap-2 text-meta text-muted-foreground">
          <span className="min-w-0 truncate">{modelName}</span>
          <span className="shrink-0 tabular-nums">
            {messageCountText(messageCount)}
          </span>
        </div>
      </Node.Section>
      {hasPrompts ? (
        <Node.Section className={cn(!sequenceHandleId && "pb-4")}>
          <Node.SectionTitle>Prompts</Node.SectionTitle>
          <ul className="flex flex-col gap-1">
            {prompts.map((prompt) => (
              <li
                className="relative flex items-center gap-2 text-sm"
                data-slot="chat-prompt-row"
                key={prompt.id}
              >
                <span className="min-w-0 flex-1 truncate">{prompt.name}</span>
                <span className="shrink-0 text-meta text-muted-foreground tabular-nums">
                  {`v${prompt.revision}`}
                </span>
                {prompt.onCanvas ? (
                  <span className="sr-only">On canvas</span>
                ) : null}
                <span
                  className={cn(
                    "absolute top-1/2 grid translate-x-1/2 -translate-y-1/2 place-items-center",
                    NODE_SOCKET_SEAT_LAYER_CLASS,
                    NODE_SOCKET_RIM_RIGHT_CLASS,
                    NODE_SOCKET_SEAT_CLASS
                  )}
                  data-slot="chat-prompt-socket"
                >
                  <Handle
                    aria-label={`Prompt ${prompt.name} output`}
                    className="nodrag !top-0 !right-0 !h-full !min-h-0 !w-full !min-w-0 !translate-x-0 !translate-y-0 !transform-none border-0 bg-transparent opacity-0"
                    id={prompt.handleId}
                    isConnectable={promptsConnectable}
                    position={Position.Right}
                    type="source"
                  />
                  <NodeSocket
                    required
                    shape="circle"
                    side="right"
                    subtype="text"
                  />
                </span>
              </li>
            ))}
          </ul>
        </Node.Section>
      ) : null}
      {sequenceHandleId ? (
        <Node.Section className="pb-4">
          <Node.OutputRow
            handleId={sequenceHandleId}
            isConnectable={promptsConnectable}
            label="Prompt sequence"
            shape="square"
            subtype="table"
          />
        </Node.Section>
      ) : null}
    </Node>
  );
}
