import { useStore } from "@nanostores/react";
import {
  $flowLlmCompletions,
  $flowRuns,
  downloadBlob,
  fieldScope,
  mergeNodeDataPatch,
  NodeCloseButton,
  STRUCTURE_SCOPE,
  useAssetUrl,
  useCanvasHistory,
  useNodeName,
  useUpdateNodeData,
} from "@splayflo/flow";
import { DepthPreviewNode, type DepthStatusTone } from "@splayflo/uikit";
import {
  type NodeProps,
  useNodeConnections,
  useNodesData,
  useReactFlow,
} from "@xyflow/react";
import { useMemo } from "react";
import {
  DEPTH_PREVIEW_DEPTH_HANDLE,
  DEPTH_PREVIEW_ORIGINAL_HANDLE,
} from "@/components/Flow/constants";
import { readDepthPreviewSettings } from "./utils/readDepthPreviewSettings";
import { resolveDepthPreviewImage } from "./utils/resolveDepthPreviewImage";
import { swapDepthPreviewEdges } from "./utils/swapDepthPreviewEdges";

export function DepthPreviewFlowNode({ id, data, dragging }: NodeProps) {
  const history = useCanvasHistory();
  const reactFlow = useReactFlow();
  const updateData = useUpdateNodeData(id, mergeNodeDataPatch);
  const naming = useNodeName(id, "depthPreview", data).titleProps;
  const settings = readDepthPreviewSettings(data);
  const originalEdge = useNodeConnections({
    handleType: "target",
    handleId: DEPTH_PREVIEW_ORIGINAL_HANDLE,
  })[0];
  const depthEdge = useNodeConnections({
    handleType: "target",
    handleId: DEPTH_PREVIEW_DEPTH_HANDLE,
  })[0];
  const sourceIds = useMemo(
    () =>
      [...new Set([originalEdge?.source, depthEdge?.source])].filter(
        (sourceId): sourceId is string => sourceId !== undefined
      ),
    [originalEdge?.source, depthEdge?.source]
  );
  const sources = useNodesData(sourceIds);
  const runs = useStore($flowRuns);
  const completions = useStore($flowLlmCompletions);
  const original = resolveDepthPreviewImage(
    sources.find((source) => source.id === originalEdge?.source),
    originalEdge?.sourceHandle,
    runs,
    completions
  );
  const depth = resolveDepthPreviewImage(
    sources.find((source) => source.id === depthEdge?.source),
    depthEdge?.sourceHandle,
    runs,
    completions
  );
  const originalUrl = useAssetUrl(original?.assetId);
  const depthUrl = useAssetUrl(depth?.assetId);
  // Connecting both sockets is the user's pairing assertion. This stamp
  // tracks that exact asset pair; it cannot prove semantic correspondence.
  const pairId =
    original && depth ? JSON.stringify([original.assetId, depth.assetId]) : "";
  let inputMessage: string | undefined;
  let inputDetail: string | undefined;
  let inputTone: DepthStatusTone = "idle";
  if (!(originalEdge && depthEdge)) {
    inputMessage = "Connect an image and its depth map";
  } else if (!(original && depth)) {
    inputMessage = "One image per wire";
    inputDetail = "Use Reduce to pick one from a collection";
    inputTone = "warning";
  } else if (originalUrl.blobPending || depthUrl.blobPending) {
    inputMessage = "Loading images…";
    inputTone = "busy";
  } else if (!(originalUrl.hasBlob && depthUrl.hasBlob)) {
    inputMessage = "Image missing from this browser";
    inputDetail = "Re-import it or run its source again";
    inputTone = "danger";
  }

  return (
    <DepthPreviewNode
      {...settings}
      depth={
        depth && depthUrl.src
          ? {
              src: depthUrl.src,
              name: depth.name,
              width: depth.width,
              height: depth.height,
              pairId,
            }
          : undefined
      }
      depthConnected={depthEdge !== undefined}
      depthSize={
        depth ? { width: depth.width, height: depth.height } : undefined
      }
      headerActions={<NodeCloseButton />}
      inputDetail={inputDetail}
      inputMessage={inputMessage}
      inputTone={inputTone}
      lifted={dragging}
      naming={naming}
      onConventionChange={(convention) =>
        history.record("Depth encoding", () => updateData({ convention }), {
          scope: fieldScope(id, ["convention"]),
        })
      }
      onExportFile={(file) => downloadBlob(file.blob, file.name)}
      onMotionChange={(motion) =>
        history.record("Loop motion", () => updateData({ motion }), {
          scope: fieldScope(id, ["motion"]),
        })
      }
      onPlayingChange={(playing) =>
        history.record("Preview playback", () => updateData({ playing }), {
          scope: fieldScope(id, ["playing"]),
        })
      }
      // React Flow's resizer writes the size onto the node. This records only
      // that the size came from the user, so `reconcileNodeSizes` keeps it
      // instead of returning the card to hugging its content on load.
      onSizeChange={() => updateData({ cardFit: "manual" })}
      onSpeedChange={(speed) =>
        history.record("Preview speed", () => updateData({ speed }), {
          scope: fieldScope(id, ["speed"]),
        })
      }
      onStrengthChange={(strength) =>
        history.record("Preview strength", () => updateData({ strength }), {
          scope: fieldScope(id, ["strength"]),
          coalesceKey: `${id}:depthStrength`,
        })
      }
      onStrengthCommit={() => history.breakCoalescing()}
      onSwapInputs={() =>
        history.record(
          "Swap inputs",
          () => reactFlow.setEdges((edges) => swapDepthPreviewEdges(edges, id)),
          { scope: STRUCTURE_SCOPE }
        )
      }
      original={
        original && originalUrl.src
          ? {
              src: originalUrl.src,
              name: original.name,
              width: original.width,
              height: original.height,
              pairId,
            }
          : undefined
      }
      originalConnected={originalEdge !== undefined}
      originalSize={
        original
          ? { width: original.width, height: original.height }
          : undefined
      }
      resizable
      sized={data.cardFit === "manual"}
    />
  );
}
