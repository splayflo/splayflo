import { MediaNode, Node } from "@splayflo/uikit";
import { useNodeConnections, useUpdateNodeInternals } from "@xyflow/react";
import * as React from "react";
import type { ImportableMediaKind } from "@/assets/types";
import { NodeCloseButton } from "@/editor/components/NodeCloseButton/NodeCloseButton";
import { NodeNameSparkle } from "@/editor/components/NodeNameSparkle/NodeNameSparkle";
import { useImportMedia } from "@/editor/MediaImportContext";
import { MEDIA_FILE_ACCEPT } from "@/media/constants";
import { useAssetUrl } from "@/nodes/image/useAssetUrl/useAssetUrl";
import { DATATYPE_SOCKETS } from "@/registry/datatypeSockets.constants";
import { $flowMediaImports } from "@/stores/flowMediaImports";
import { socketStateForRow } from "@/utils/socketStateForRow";
import { useNodeName } from "@/utils/useNodeName/useNodeName";
import { usePublishNodeState } from "@/utils/usePublishNodeState/usePublishNodeState";
import { useStoreSlice } from "@/utils/useStoreSlice/useStoreSlice";
import { mergeNodeDataPatch } from "@/utils/useUpdateNodeData/mergeNodeDataPatch";
import { useUpdateNodeData } from "@/utils/useUpdateNodeData/useUpdateNodeData";
import { getMediaNodeState } from "./getMediaNodeState";
import { getMediaPhase } from "./getMediaPhase";

export function MediaFlowNode({
  id,
  data,
  dragging,
  outHandles,
}: {
  id: string;
  data: Record<string, unknown>;
  dragging?: boolean;
  outHandles: Readonly<Record<ImportableMediaKind, string>>;
}) {
  const importMedia = useImportMedia();
  const importing = useStoreSlice($flowMediaImports, (ids) => ids.has(id));
  const handleFiles = React.useCallback(
    (files: File[]) => {
      importMedia?.({ files, origin: { x: 0, y: 0 }, targetNodeId: id });
    },
    [id, importMedia]
  );
  const { media } = getMediaNodeState(data);
  // A model file is never shown as media: it is stored, not imported.
  const kind = media && media.kind !== "model" ? media.kind : "image";
  const { src, blobPending, hasBlob } = useAssetUrl(media?.assetId);
  const outHandle = outHandles[kind];
  const updateNodeInternals = useUpdateNodeInternals();
  React.useEffect(() => {
    updateNodeInternals(id);
  }, [id, outHandle, updateNodeInternals]);
  const isWired =
    useNodeConnections({ handleType: "source", handleId: outHandle }).length >
    0;
  const phase = getMediaPhase({
    storing: importing,
    hasRef: media !== null,
    blobPending,
    hasBlob,
  });
  const nodeState =
    phase === "loading"
      ? "running"
      : phase === "ready"
        ? "complete"
        : phase === "error"
          ? "error"
          : "idle";
  usePublishNodeState(id, nodeState);
  const namingState = useNodeName(id, "media", data);
  const naming = namingState.titleProps;
  const updateData = useUpdateNodeData(id, mergeNodeDataPatch);
  // React Flow's resizer writes the size onto the node itself. All this has to
  // record is that the size came from the user: `reconcileNodeSizes` strips a
  // pinned size off a hint-sized card on every load, and this flag is what
  // holds the resize back from that.
  const stopHugging = React.useCallback(
    () => updateData({ cardFit: "manual" }),
    [updateData]
  );

  return (
    <MediaNode
      accept={MEDIA_FILE_ACCEPT}
      errorMessage={phase === "error" ? "Media data missing" : undefined}
      headerActions={<NodeCloseButton />}
      hint={typeof data.helpText === "string" ? data.helpText : undefined}
      kind={kind}
      lifted={dragging}
      meta={
        media
          ? {
              name: media.name,
              size: media.size,
              width: "width" in media ? media.width : undefined,
              height: "height" in media ? media.height : undefined,
              durationMs: "durationMs" in media ? media.durationMs : undefined,
            }
          : undefined
      }
      naming={{
        ...naming,
        nameAction: (
          <NodeNameSparkle
            canName={media !== null && (media.kind !== "image" || hasBlob)}
            hasSource
            input={media?.kind === "image" ? "image" : "text"}
            isPending={namingState.isNaming}
            nodeId={id}
            onRequest={() => {
              if (!media) {
                return;
              }
              // An image is named from its pixels. Only media the model cannot
              // look at falls back to the filename.
              namingState.requestName(
                media.kind === "image"
                  ? { imageAssetId: media.assetId }
                  : { text: media.name }
              );
            }}
          />
        ),
      }}
      onFiles={handleFiles}
      onSizeChange={stopHugging}
      phase={phase}
      resizable
      sized={data.cardFit === "manual"}
      src={src}
      state={nodeState}
      title={naming.kind}
    >
      <Node.OutputRow
        {...DATATYPE_SOCKETS[kind]}
        handleId={outHandle}
        label="Media"
        socketState={socketStateForRow({ isRunning: false, isWired })}
      />
    </MediaNode>
  );
}
