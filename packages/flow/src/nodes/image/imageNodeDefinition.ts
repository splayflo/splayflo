import type { NodeProps, NodeTypes } from "@xyflow/react";
import * as React from "react";
import { mediaNameSource } from "@/nodes/nameSources/mediaNameSource";
import type { FlowNodeSpec } from "../../registry/types";
import { ImageFlowNode } from "./ImageFlowNode";

/**
 * Creates a generic image source node definition with its component bound.
 * Image nodes hold one stored image (as a MediaRef in node data) and expose
 * it on a single output handle.
 */
export function createImageNodeDefinition<
  TState extends Record<string, unknown>,
>(
  imageOutHandle: string,
  stateCreator: () => TState
): FlowNodeSpec<TState, "image"> & { component: NodeTypes[string] } {
  function BoundImageNode(props: NodeProps) {
    return React.createElement(ImageFlowNode, {
      id: props.id,
      data: props.data,
      dragging: props.dragging,
      outHandle: imageOutHandle,
    });
  }

  return {
    kind: "image",
    title: "Image",
    defaultPosition: { x: -360, y: 600 },
    nameSource: mediaNameSource,
    createState: stateCreator,
    inputs: [],
    outputs: [imageOutHandle],
    // This definition does not declare any fields for undo.
    component: BoundImageNode,
  };
}
