import { useStore } from "@nanostores/react";
import { ChatNodeCard, Node } from "@splayflo/uikit";
import { useReactFlow, useUpdateNodeInternals } from "@xyflow/react";
import * as React from "react";
import { NodeCloseButton } from "@/editor/components/NodeCloseButton";
import { useCanvasWriterStatus } from "@/editor/FlowPersistenceContext";
import { llmInputRoster } from "@/nodes/llm/llmInputRoster/llmInputRoster";
import { $flowOpenPanel, openFlowPanel } from "@/stores/flowOpenPanel";
import { $modelCatalog } from "@/stores/modelCatalog";
import { socketStateForRow } from "@/utils/socketStateForRow";
import { usePublishNodeState } from "@/utils/usePublishNodeState/usePublishNodeState";
import { chatPromptSourceHandle } from "./chatPromptSourceHandle";
import { collectPromptBlocks } from "./collectPromptBlocks";
import { readChatNodeData } from "./readChatNodeData";
import {
  CHAT_PROMPT_OUTPUTS,
  type ChatPromptSourceData,
} from "./readChatPromptOutput";
import type { ChatNodeConfig } from "./types";
import { useChatConversation } from "./useChatConversation/useChatConversation";
import { useChatSockets } from "./useChatSockets/useChatSockets";
import { useLinkedBlockIds } from "./useLinkedBlockIds/useLinkedBlockIds";

/**
 * The chat on the canvas. A click on the card, or Enter while it has focus,
 * makes it the active card: its conversation opens in the panel beside the
 * canvas, in the tab that holds the canvas only, and another chat's click
 * switches the panel (chat panel curtain spec, "The active card"). Selecting
 * or dragging the card opens nothing.
 */
export function ChatFlowNode({
  id,
  data,
  dragging,
  config,
}: {
  id: string;
  data: ChatPromptSourceData;
  dragging?: boolean;
  config: ChatNodeConfig<string>;
}) {
  const chat = readChatNodeData(data);
  const writerStatus = useCanvasWriterStatus();
  const active = useStore($flowOpenPanel) === id;
  const rootRef = React.useRef<HTMLDivElement>(null);
  const pressedAt = React.useRef<{ x: number; y: number } | null>(null);
  // Enter on the focused card: React Flow's wrapper holds the focus, so the
  // key never reaches the card's own element.
  React.useEffect(() => {
    const wrapper = rootRef.current?.closest(".react-flow__node");
    if (!(wrapper instanceof HTMLElement) || writerStatus !== "owner") {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Enter" && event.target === wrapper) {
        openFlowPanel(id);
      }
    };
    wrapper.addEventListener("keydown", onKeyDown);
    return () => wrapper.removeEventListener("keydown", onKeyDown);
  }, [id, writerStatus]);
  const { ordered, streaming } = useChatConversation(id, config);
  const sockets = useChatSockets(id, config);
  const catalog = useStore($modelCatalog);
  const linked = useLinkedBlockIds(chat.promptLinks, config.textEditorKind);
  const contextWired = sockets.context !== null;
  const isStreaming = streaming !== null;

  const modelName =
    catalog.models.find((model) => model.id === chat.modelRef)?.name ??
    chat.modelRef;
  const blocks = React.useMemo(() => collectPromptBlocks(ordered), [ordered]);
  const outputs = React.useMemo(
    () =>
      new Map(
        blocks.flatMap((block) => {
          const latest = block.revisions.at(-1);
          return latest && latest.body.trim() !== ""
            ? [[chatPromptSourceHandle(block.id), latest]]
            : [];
        })
      ),
    [blocks]
  );
  const projected = data[CHAT_PROMPT_OUTPUTS];
  const { setNodes } = useReactFlow();
  React.useEffect(() => {
    if (projected === outputs || (!projected && outputs.size === 0)) {
      return;
    }
    setNodes((nodes) =>
      nodes.map((node) =>
        node.id === id
          ? { ...node, data: { ...node.data, [CHAT_PROMPT_OUTPUTS]: outputs } }
          : node
      )
    );
  }, [id, outputs, projected, setNodes]);
  // Published prompts are already available to a cascade without a Chat run.
  usePublishNodeState(id, projected?.size ? "complete" : "idle");
  const prompts = React.useMemo(
    () =>
      blocks.flatMap((block) => {
        const latest = block.revisions.at(-1);
        return latest
          ? [
              {
                id: block.id,
                handleId: chatPromptSourceHandle(block.id),
                name: latest.name,
                revision: latest.revision,
                onCanvas: linked.has(block.id),
              },
            ]
          : [];
      }),
    [blocks, linked]
  );
  const updateNodeInternals = useUpdateNodeInternals();
  React.useEffect(() => {
    updateNodeInternals(id);
  }, [id, prompts, updateNodeInternals]);

  return (
    // Keyboard users activate the card with Enter on React Flow's focused
    // wrapper (the effect above), not on this element.
    // biome-ignore lint/a11y/noStaticElementInteractions: see above
    // biome-ignore lint/a11y/noNoninteractiveElementInteractions: see above
    // biome-ignore lint/a11y/useKeyWithClickEvents: see above
    <div
      data-slot="chat-node"
      onClick={(event) => {
        // A press on a socket, a button or a field inside the card is its own.
        const fromControl =
          event.target instanceof Element &&
          event.target.closest(
            "button, input, textarea, select, [contenteditable], .react-flow__handle, [data-slot='chat-prompt-socket']"
          ) !== null;
        // A click that ends a drag moved the card; it activates nothing.
        const start = pressedAt.current;
        const moved =
          start === null ||
          Math.hypot(event.clientX - start.x, event.clientY - start.y) > 4;
        if (writerStatus === "owner" && !fromControl && !moved) {
          openFlowPanel(id);
        }
      }}
      onPointerDown={(event) => {
        pressedAt.current = { x: event.clientX, y: event.clientY };
      }}
      ref={rootRef}
    >
      <ChatNodeCard
        active={active}
        contextRow={
          <Node.Row
            binding={contextWired ? "wired" : "inline"}
            handleId={config.handles.context}
            isConnectable={!contextWired}
            label="Context"
            shape="circle"
            socketState={socketStateForRow({
              isRunning: isStreaming,
              isWired: contextWired,
            })}
            subtype="text"
            wiredValue={contextWired ? sockets.context || undefined : undefined}
          >
            <p className="flex h-(--node-row-line) items-center truncate text-meta text-muted-foreground">
              {chat.contextPrompt.trim() === "" ? "None" : chat.contextPrompt}
            </p>
          </Node.Row>
        }
        headerActions={<NodeCloseButton />}
        inputsRow={
          <Node.Row
            binding="fanin"
            emptyHint="Wire text or images to talk about them."
            faninInputs={llmInputRoster(sockets.fanin)}
            faninLocked={isStreaming || writerStatus !== "owner"}
            handleId={config.handles.input}
            label="Inputs"
            shape="hexagon"
            socketState={socketStateForRow({
              isRunning: isStreaming,
              isWired: sockets.inputCount > 0,
            })}
            subtype="polymorphic"
            wiredCount={sockets.inputCount}
          />
        }
        lifted={dragging}
        messageCount={ordered.length}
        modelName={modelName}
        prompts={prompts}
        promptsConnectable={writerStatus === "owner"}
        sequenceHandleId={config.handles.sequence}
        title={chat.name?.trim() ? chat.name : config.title}
      />
    </div>
  );
}
