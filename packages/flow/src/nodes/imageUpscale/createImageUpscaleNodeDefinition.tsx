import type { NodeProps, NodeTypes } from "@xyflow/react";
import type { FlowNodeSpec } from "@/registry/types";
import {
  DEFAULT_IMAGE_UPSCALE_MODEL,
  IMAGE_UPSCALE_IN,
  IMAGE_UPSCALE_KIND,
  IMAGE_UPSCALE_OUT,
} from "./constants";
import { ImageUpscaleNode } from "./ImageUpscaleNode";
import type { ImageUpscaleNodeConfig, ImageUpscaleNodeState } from "./types";

export function createImageUpscaleNodeDefinition(
  config: ImageUpscaleNodeConfig
): FlowNodeSpec<ImageUpscaleNodeState, "imageUpscale"> & {
  component: NodeTypes[string];
} {
  function BoundImageUpscaleNode(props: NodeProps) {
    return (
      <ImageUpscaleNode
        config={config}
        data={props.data}
        dragging={props.dragging}
        id={props.id}
      />
    );
  }
  return {
    kind: IMAGE_UPSCALE_KIND,
    title: "Upscale Image",
    defaultPosition: { x: 360, y: 300 },
    createState: () => ({
      kind: IMAGE_UPSCALE_KIND,
      name: "",
      nameCleared: false,
      modelRef: DEFAULT_IMAGE_UPSCALE_MODEL,
      settings: {},
      runCount: 1,
      media: null,
    }),
    inputs: [IMAGE_UPSCALE_IN],
    outputs: [IMAGE_UPSCALE_OUT],
    requiredInputs: [IMAGE_UPSCALE_IN],
    isExcludedInput: (edge) => edge.targetHandle !== IMAGE_UPSCALE_IN,
    undoableDataKeys: ["settings", "modelRef", "runCount"],
    localDataKeys: ["media"],
    llmHistoryModality: "image",
    component: BoundImageUpscaleNode,
  };
}
