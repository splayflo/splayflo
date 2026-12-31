import type { NodeProps, NodeTypes } from "@xyflow/react";
import type { MediaRef } from "@/assets/types";
import type { GenerationNodeTransport } from "@/nodes/llm/generation/types";
import type { ResolveSourcePayload } from "@/nodes/videoUpscale/types";
import type { FlowNodeSpec } from "@/registry/types";
import {
  SEGMENT_IMAGE_CUTOUT,
  SEGMENT_IMAGE_IN,
  SEGMENT_IMAGE_KIND,
  SEGMENT_IMAGE_MASK,
} from "./constants";
import { SegmentImageNode } from "./SegmentImageNode";

export type SegmentImageNodeConfig = {
  generation?: GenerationNodeTransport;
  resolveSourcePayload: ResolveSourcePayload;
  notify: (message: string) => void;
};

type State = {
  kind: typeof SEGMENT_IMAGE_KIND;
  name: string;
  object: string;
  media: MediaRef | null;
  segmentCutout: MediaRef | null;
};

export function createSegmentImageNodeDefinition(
  config: SegmentImageNodeConfig
): FlowNodeSpec<State, typeof SEGMENT_IMAGE_KIND> & {
  component: NodeTypes[string];
} {
  function BoundSegmentImageNode({ id, data, dragging }: NodeProps) {
    return (
      <SegmentImageNode
        config={config}
        data={data}
        dragging={dragging}
        id={id}
      />
    );
  }
  return {
    kind: SEGMENT_IMAGE_KIND,
    title: "Segment Image",
    defaultPosition: { x: 360, y: 300 },
    createState: () => ({
      kind: SEGMENT_IMAGE_KIND,
      name: "",
      object: "",
      media: null,
      segmentCutout: null,
    }),
    inputs: [SEGMENT_IMAGE_IN],
    outputs: [SEGMENT_IMAGE_MASK, SEGMENT_IMAGE_CUTOUT],
    outputLabels: {
      [SEGMENT_IMAGE_MASK]: "Mask",
      [SEGMENT_IMAGE_CUTOUT]: "Cutout",
    },
    requiredInputs: [SEGMENT_IMAGE_IN],
    isExcludedInput: ({ targetHandle }) => targetHandle !== SEGMENT_IMAGE_IN,
    undoableDataKeys: ["object"],
    localDataKeys: ["media", "segmentCutout"],
    llmHistoryModality: "image",
    component: BoundSegmentImageNode,
  };
}
