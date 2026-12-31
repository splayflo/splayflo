import {
  AUDIO_SPEED_OUT,
  AudioSpeedCard,
  type AudioSpeedSettings,
  type NodeCardLayout,
  type NodeState,
} from "@splayflo/uikit";
import { useNodeConnections, useNodesData } from "@xyflow/react";
import { useMemo } from "react";
import { toMediaRef } from "@/assets/toMediaRef";
import { useCanvasHistory } from "@/canvasHistory/CanvasHistoryContext";
import { fieldScope } from "@/canvasHistory/scopePresets";
import { NodeCloseButton } from "@/editor/components/NodeCloseButton/NodeCloseButton";
import { useAssetUrl } from "@/nodes/image/useAssetUrl/useAssetUrl";
import type { ResolveSourcePayload } from "@/nodes/parallaxScene/types";
import { useFlowStorage } from "@/storage/FlowStorageContext";
import { downloadBlob } from "@/utils/downloadBlob/downloadBlob";
import { useNodeName } from "@/utils/useNodeName/useNodeName";
import { usePublishNodeState } from "@/utils/usePublishNodeState/usePublishNodeState";
import { mergeNodeDataPatch } from "@/utils/useUpdateNodeData/mergeNodeDataPatch";
import { useUpdateNodeData } from "@/utils/useUpdateNodeData/useUpdateNodeData";
import { audioSpeedPlan } from "./audioSpeedPlan";
import { useAudioSpeedRun } from "./useAudioSpeedRun";

export function AudioSpeedNode({
  id,
  data,
  dragging,
  resolveSourcePayload,
}: {
  id: string;
  data: Record<string, unknown>;
  dragging: boolean;
  resolveSourcePayload: ResolveSourcePayload;
}) {
  const history = useCanvasHistory();
  const update = useUpdateNodeData(id, mergeNodeDataPatch);
  const { media } = useFlowStorage();
  const input = useNodeConnections({ handleType: "target" });
  const sourceIds = useMemo(
    () => [...new Set(input.map((edge) => edge.source))],
    [input]
  );
  const sources = useNodesData(sourceIds);
  const plan = useMemo(
    () =>
      audioSpeedPlan(
        data,
        input,
        (sourceId) => sources.find((node) => node.id === sourceId),
        resolveSourcePayload
      ),
    [data, input, sources, resolveSourcePayload]
  );
  const audio = useAssetUrl(plan.audio?.assetId);
  const video = useAssetUrl(plan.video?.assetId);
  const outputWired =
    useNodeConnections({ handleType: "source", handleId: AUDIO_SPEED_OUT })
      .length > 0;
  const stored = toMediaRef(data.media);
  const result = stored?.kind === "video" ? stored : undefined;
  const render = useAudioSpeedRun(id, resolveSourcePayload, plan.key);
  const naming = useNodeName(id, "audioSpeed", data, render.isOwner).titleProps;
  const current = Boolean(result && plan.key && data.renderKey === plan.key);
  const state: NodeState = render.progress
    ? "running"
    : current
      ? "complete"
      : plan.wired
        ? "ready"
        : "idle";
  usePublishNodeState(id, state);

  function change(settings: AudioSpeedSettings) {
    if (render.isOwner()) {
      history.record("Edit audio speed", () => update({ settings }), {
        scope: fieldScope(id, ["settings"]),
        coalesceKey: `${id}:audioSpeedSettings`,
      });
    }
  }

  function changeLayout(cardLayout: NodeCardLayout) {
    if (render.isOwner()) {
      history.record(
        "Change Audio Speed layout",
        () => update({ cardLayout }),
        {
          scope: fieldScope(id, ["cardLayout"]),
        }
      );
    }
  }

  return (
    <AudioSpeedCard
      audio={
        audio.src && plan.audio
          ? { src: audio.src, name: plan.audio.name }
          : undefined
      }
      headerActions={<NodeCloseButton />}
      layoutControl={{
        value: data.cardLayout === "wide" ? "wide" : "compact",
        onChange: changeLayout,
        disabled: !render.writable,
      }}
      lifted={dragging}
      naming={naming}
      onChange={change}
      outputWired={outputWired}
      renderControl={{
        canRun: render.writable && !current,
        state,
        progress: render.progress,
        error:
          render.error ??
          (plan.audio && !audio.blobPending && !audio.hasBlob
            ? "The soundtrack could not be loaded."
            : null) ??
          (plan.video && !video.blobPending && !video.hasBlob
            ? "The source video could not be loaded."
            : null),
        outputLabel: result
          ? `MP4 · ${result.width}×${result.height}`
          : undefined,
        stale: Boolean(result && !current),
        run: (input) => {
          if (plan.key) {
            render.run({ key: plan.key, input });
          }
        },
        stop: render.stop,
        download: result
          ? async () => {
              const blob = await media.get(result.assetId);
              if (blob) {
                downloadBlob(blob, result.name);
              }
            }
          : undefined,
      }}
      value={plan.settings}
      video={
        video.src && plan.video
          ? { src: video.src, name: plan.video.name }
          : undefined
      }
    />
  );
}
