import {
  MEDIA_NODE_MAX_CARD_HEIGHT_PX,
  MEDIA_NODE_WIDTH_PX,
} from "@splayflo/uikit";
import type { NodeProps, NodeTypes } from "@xyflow/react";
import * as React from "react";
import type { ImportableMediaKind } from "@/assets/types";
import { mediaNameSource } from "@/nodes/nameSources/mediaNameSource";
import type { FlowNodeSpec } from "@/registry/types";
import { MediaFlowNode } from "./MediaFlowNode";

// `cardFit` is absent on purpose: a resize writes it, and a resize is not
// undoable. No data type names the media card's state, so this is a plain
// string list.
const MEDIA_UNDOABLE_DATA_KEYS: readonly string[] = [];

export function createMediaNodeDefinition<
  TState extends Record<string, unknown>,
>(
  mediaOutHandles: Readonly<Record<ImportableMediaKind, string>>,
  stateCreator: () => TState
): FlowNodeSpec<TState, "media"> & { component: NodeTypes[string] } {
  function BoundMediaNode(props: NodeProps) {
    return React.createElement(MediaFlowNode, {
      id: props.id,
      data: props.data,
      dragging: props.dragging,
      outHandles: mediaOutHandles,
    });
  }

  return {
    kind: "media",
    title: "Media",
    defaultPosition: { x: -360, y: 600 },
    initialWidth: MEDIA_NODE_WIDTH_PX,
    initialHeight: MEDIA_NODE_MAX_CARD_HEIGHT_PX,
    // The card hugs whatever the file turns out to be, so the size above is
    // only what framing and grid layout assume until the DOM is measured.
    // Pinned, React Flow would keep it as an inline height forever and every
    // short card would carry dead click and selection area below it.
    sizing: "hint",
    nameSource: mediaNameSource,
    createState: stateCreator,
    inputs: [],
    outputs: Object.values(mediaOutHandles),
    undoableDataKeys: MEDIA_UNDOABLE_DATA_KEYS,
    component: BoundMediaNode,
  };
}
