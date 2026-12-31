import type { NodeProps, NodeTypes } from "@xyflow/react";
import type { FlowNodeSpec } from "@/registry/types";
import { type CaptureFrameConfig, CaptureFrameNode } from "./CaptureFrameNode";
import {
  CAPTURE_FRAME_IN,
  CAPTURE_FRAME_KIND,
  CAPTURE_FRAME_OUT,
  CAPTURE_FRAME_TITLE,
} from "./constants";
import { SavedCaptureFrameNode } from "./SavedCaptureFrameNode";

export function createCaptureFrameNodeDefinition(
  config: CaptureFrameConfig
): FlowNodeSpec<Record<string, unknown>, typeof CAPTURE_FRAME_KIND> & {
  component: NodeTypes[string];
} {
  function BoundCaptureFrameNode({ id, data, dragging }: NodeProps) {
    if (config.onInspectSavedMedia) {
      return (
        <SavedCaptureFrameNode
          data={data}
          id={id}
          inspect={config.onInspectSavedMedia}
        />
      );
    }
    return (
      <CaptureFrameNode
        config={config}
        data={data}
        dragging={dragging}
        id={id}
      />
    );
  }

  return {
    kind: CAPTURE_FRAME_KIND,
    title: CAPTURE_FRAME_TITLE,
    pickerGroup: "Combine",
    defaultPosition: { x: 360, y: 200 },
    initialWidth: 320,
    sizing: "hint",
    createState: () => ({
      kind: CAPTURE_FRAME_KIND,
      name: "",
      nameCleared: false,
      media: null,
    }),
    inputs: [CAPTURE_FRAME_IN],
    outputs: [CAPTURE_FRAME_OUT],
    outputLabels: { [CAPTURE_FRAME_OUT]: "Image" },
    isExcludedInput: () => true,
    localDataKeys: ["media"],
    llmHistoryModality: "image",
    allowReaderInspection: config.onInspectSavedMedia !== undefined,
    component: BoundCaptureFrameNode,
  };
}
