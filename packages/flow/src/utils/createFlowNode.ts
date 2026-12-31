import type { Node, XYPosition } from "@xyflow/react";
import type { FlowNodeSpec } from "@/registry/types";
import { nodeSizeFields } from "./nodeSizeFields/nodeSizeFields";

export function createFlowNode<
  TState extends Record<string, unknown>,
  TKind extends string,
>(
  definition: FlowNodeSpec<TState, TKind>,
  id: string,
  position?: XYPosition
): Node<TState, TKind> {
  return {
    id,
    type: definition.kind,
    position: position ?? definition.defaultPosition,
    data: definition.createState(),
    ...nodeSizeFields(definition),
  };
}
