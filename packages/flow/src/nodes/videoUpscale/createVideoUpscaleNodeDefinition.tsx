import type { NodeProps, NodeTypes } from "@xyflow/react";
import type { FlowNodeSpec } from "@/registry/types";
import { VIDEO_UPSCALE_KIND } from "./constants";
import { createVideoUpscaleNodeState } from "./createVideoUpscaleNodeState";
import type { VideoUpscaleNodeConfig, VideoUpscaleNodeState } from "./types";
import { VideoUpscaleNode } from "./VideoUpscaleNode";

const UNDOABLE_DATA_KEYS = [
  "settings",
  "modelRef",
] satisfies readonly (keyof VideoUpscaleNodeState)[];

export function createVideoUpscaleNodeDefinition(
  config: VideoUpscaleNodeConfig
): FlowNodeSpec<VideoUpscaleNodeState, "videoUpscale"> & {
  component: NodeTypes[string];
} {
  function BoundVideoUpscaleNode(props: NodeProps) {
    return (
      <VideoUpscaleNode
        config={config}
        data={props.data}
        dragging={props.dragging}
        id={props.id}
      />
    );
  }

  return {
    kind: VIDEO_UPSCALE_KIND,
    title: "Upscale Video",
    defaultPosition: { x: 360, y: 300 },
    createState: createVideoUpscaleNodeState,
    inputs: [config.inHandle],
    outputs: [config.outHandle],
    requiredInputs: [config.inHandle],
    undoableDataKeys: UNDOABLE_DATA_KEYS,
    localDataKeys: ["media"],
    // The modality `VideoUpscaleNode` gives `useLlmHistory`.
    llmHistoryModality: "video",
    component: BoundVideoUpscaleNode,
  };
}
