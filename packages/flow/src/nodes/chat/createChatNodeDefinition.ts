import type { NodeProps, NodeTypes } from "@xyflow/react";
import * as React from "react";
import type { FlowNodePanelProps, FlowNodeSpec } from "@/registry/types";
import { $modelCatalog } from "@/stores/modelCatalog";
import { ChatFlowNode } from "./ChatFlowNode";
import { ChatFlowPanel } from "./ChatFlowPanel";
import { CHAT_DEFAULT_MODEL_REF, CHAT_DEFAULT_SETTINGS } from "./constants";
import type { ChatNodeConfig, ChatNodeData, ChatNodeState } from "./types";

const CHAT_UNDOABLE_DATA_KEYS = [
  "modelRef",
  "settings",
  "contextPrompt",
] as const satisfies readonly (keyof ChatNodeData)[];

/** The Context is Yjs text when `promptFragments` is set. */
const CHAT_FRAGMENT_KEYS = [
  "contextPrompt",
] as const satisfies readonly (keyof ChatNodeData)[];

/**
 * A conversation with a text model, wired to canvas content. Prompt outputs
 * come from the node's `chat` history; sending never runs upstream nodes.
 * `promptLinks` syncs and is written outside canvas undo.
 */
export function createChatNodeDefinition<TKind extends string>(
  config: ChatNodeConfig<TKind>
): FlowNodeSpec<ChatNodeState, TKind> & { component: NodeTypes[string] } {
  function BoundChatNode(props: NodeProps) {
    return React.createElement(ChatFlowNode, {
      id: props.id,
      data: props.data,
      dragging: props.dragging,
      config,
    });
  }

  function BoundChatPanel(props: FlowNodePanelProps) {
    return React.createElement(ChatFlowPanel, { ...props, config });
  }

  return {
    kind: config.kind,
    title: config.title,
    ...(config.pickerGroup === undefined
      ? {}
      : { pickerGroup: config.pickerGroup }),
    defaultPosition: { x: 520, y: 200 },
    initialModelModality: "text",
    createState: (): ChatNodeState => {
      const modelRef =
        $modelCatalog.get().access?.initialModels?.chat ??
        CHAT_DEFAULT_MODEL_REF;
      return {
        kind: config.kind,
        modelRef,
        settings:
          modelRef === CHAT_DEFAULT_MODEL_REF ? CHAT_DEFAULT_SETTINGS : {},
        contextPrompt: "",
        promptLinks: {},
      };
    },
    inputs: [config.handles.input, config.handles.context],
    // The individual prompt sockets register when the saved history renders.
    outputs: config.handles.sequence ? [config.handles.sequence] : [],
    undoableDataKeys: CHAT_UNDOABLE_DATA_KEYS,
    // The unsent message stays on the device that typed it.
    localDataKeys: ["draft"],
    ...(config.promptFragments === true
      ? { fragmentDataKeys: CHAT_FRAGMENT_KEYS }
      : {}),
    panel: BoundChatPanel,
    component: BoundChatNode,
  };
}
