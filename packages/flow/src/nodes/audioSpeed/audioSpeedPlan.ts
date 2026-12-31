import {
  AUDIO_SPEED_AUDIO,
  AUDIO_SPEED_VIDEO,
  audioSpeedMixKey,
  DEFAULT_AUDIO_SPEED_OUTPUT,
} from "@splayflo/uikit";
import type { Edge, Node } from "@xyflow/react";
import { toMediaRef } from "@/assets/toMediaRef";
import type { ResolveSourcePayload } from "@/nodes/parallaxScene/types";
import { $flowLlmCompletions } from "@/stores/flowLlmCompletions";
import { $flowRuns } from "@/stores/flowRuns";
import { readAudioSpeedSettings } from "./readAudioSpeedSettings";

export function audioSpeedPlan(
  data: Record<string, unknown>,
  edges: readonly Pick<Edge, "source" | "sourceHandle" | "targetHandle">[],
  nodeById: (id: string) => Pick<Node, "id" | "data"> | undefined,
  resolve: ResolveSourcePayload
) {
  const wireTo = (handle: string) => {
    const matching = edges.filter((edge) => edge.targetHandle === handle);
    return matching.length === 1 ? matching[0] : undefined;
  };
  const fromWire = (edge: (typeof edges)[number] | undefined) => {
    const node = edge && nodeById(edge.source);
    return node
      ? toMediaRef(
          resolve(
            node,
            edge.sourceHandle,
            $flowRuns.get(),
            $flowLlmCompletions.get()
          )
        )
      : undefined;
  };
  const audioWire = wireTo(AUDIO_SPEED_AUDIO);
  const videoWire = wireTo(AUDIO_SPEED_VIDEO);
  const soundtrack = fromWire(audioWire);
  const source = fromWire(videoWire);
  const audio = soundtrack?.kind === "audio" ? soundtrack : undefined;
  const video = source?.kind === "video" ? source : undefined;
  const settings = readAudioSpeedSettings(data.settings);
  const output = settings.output ?? DEFAULT_AUDIO_SPEED_OUTPUT;
  const key =
    audio && video
      ? JSON.stringify([
          audio.assetId,
          video.assetId,
          audioSpeedMixKey(settings),
          output.resolution,
          output.fps,
        ])
      : null;
  return {
    audio,
    video,
    settings,
    output,
    key,
    wired: Boolean(audioWire && videoWire),
  };
}
