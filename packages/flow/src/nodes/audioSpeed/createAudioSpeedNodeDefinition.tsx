import {
  AUDIO_SPEED_AUDIO,
  AUDIO_SPEED_OUT,
  AUDIO_SPEED_VIDEO,
  DEFAULT_AUDIO_SPEED_SETTINGS,
} from "@splayflo/uikit";
import type { NodeProps, NodeTypes } from "@xyflow/react";
import type { ResolveSourcePayload } from "@/nodes/parallaxScene/types";
import type { FlowNodeSpec } from "@/registry/types";
import { AudioSpeedNode } from "./AudioSpeedNode";

export function createAudioSpeedNodeDefinition(
  resolveSourcePayload: ResolveSourcePayload
): FlowNodeSpec<Record<string, unknown>, "audioSpeed"> & {
  component: NodeTypes[string];
} {
  function Bound({ id, data, dragging }: NodeProps) {
    return (
      <AudioSpeedNode
        data={data}
        dragging={dragging}
        id={id}
        resolveSourcePayload={resolveSourcePayload}
      />
    );
  }
  const inputs = [AUDIO_SPEED_AUDIO, AUDIO_SPEED_VIDEO];
  return {
    kind: "audioSpeed",
    title: "Audio Speed",
    defaultPosition: { x: -360, y: 300 },
    initialWidth: 448,
    initialHeight: 660,
    sizing: "hint",
    inputs,
    requiredInputs: inputs,
    isExcludedInput: ({ targetHandle }) =>
      targetHandle !== AUDIO_SPEED_AUDIO && targetHandle !== AUDIO_SPEED_VIDEO,
    outputs: [AUDIO_SPEED_OUT],
    outputLabels: { [AUDIO_SPEED_OUT]: "Video" },
    undoableDataKeys: ["settings", "cardLayout"],
    localDataKeys: ["media", "renderKey"],
    createState: () => ({
      kind: "audioSpeed",
      name: "",
      nameCleared: false,
      settings: structuredClone(DEFAULT_AUDIO_SPEED_SETTINGS),
      media: null,
      renderKey: null,
    }),
    component: Bound,
  };
}
