import type { NodeProps, NodeTypes } from "@xyflow/react";
import * as React from "react";
import { textEditorNameSource } from "@/nodes/nameSources/textEditorNameSource";
import type { FlowNodeSpec } from "@/registry/types";
import {
  TEXT_EDITOR_INITIAL_HEIGHT,
  TEXT_EDITOR_INITIAL_WIDTH,
  TEXT_EDITOR_KIND,
} from "./constants";
import { TextEditorFlowNode } from "./TextEditorFlowNode";
import type { TextEditorNodeConfig } from "./types";

/**
 * Creates a generic text editor node definition, binding the shared
 * TextEditorFlowNode component (mirrors createLlmNodeDefinition). Text editors
 * author markdown that flows downstream via the out handle; the import input
 * snapshots wired upstream text into the version history. Apps inject their
 * domain candidate resolver.
 */
export function createTextEditorNodeDefinition<
  TState extends Record<string, unknown>,
>(
  config: TextEditorNodeConfig<TState>
): FlowNodeSpec<TState, "textEditor"> & { component: NodeTypes[string] } {
  function BoundTextEditorFlowNode(props: NodeProps) {
    return React.createElement(TextEditorFlowNode, {
      id: props.id,
      data: props.data,
      dragging: props.dragging,
      config,
    });
  }

  return {
    kind: TEXT_EDITOR_KIND,
    title: "Text Editor",
    defaultPosition: config.defaultPosition ?? { x: -360, y: 600 },
    initialWidth: TEXT_EDITOR_INITIAL_WIDTH,
    initialHeight: TEXT_EDITOR_INITIAL_HEIGHT,
    nameSource: textEditorNameSource,
    createState: config.stateCreator,
    inputs: [config.handles.input],
    outputs: [config.handles.out],
    ...(config.allowReaderInspection ? { allowReaderInspection: true } : {}),
    // Only the base name keys: `value` is a copy of the history cursor.
    localDataKeys: ["value"],
    component: BoundTextEditorFlowNode,
  };
}

/**
 * Determines text editor node state from the committed markdown value.
 * Sync-node semantics: committing a value fully satisfies the node. A value
 * that is blank once trimmed has nothing to send, so it reads `idle`, as the
 * LLM runner's `isEmptyPayload` would judge it.
 */
export function getTextEditorNodeState(value: string): "idle" | "complete" {
  return value.trim() === "" ? "idle" : "complete";
}
