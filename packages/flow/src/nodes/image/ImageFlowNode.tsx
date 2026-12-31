import { ImageNode, Node } from "@splayflo/uikit";
import { useNodeConnections } from "@xyflow/react";
import { useEffect } from "react";
import { isImageMediaRef } from "@/assets/isImageMediaRef";
import { NodeCloseButton } from "@/editor/components/NodeCloseButton/NodeCloseButton";
import { NodeNameSparkle } from "@/editor/components/NodeNameSparkle/NodeNameSparkle";
import { DATATYPE_SOCKETS } from "@/registry/datatypeSockets.constants";
import { socketStateForRow } from "@/utils/socketStateForRow";
import { useNodeName } from "@/utils/useNodeName/useNodeName";
import { usePublishNodeState } from "@/utils/usePublishNodeState/usePublishNodeState";
import { getImageNodeBadge } from "./getImageNodeBadge";
import { getImageNodeState } from "./getImageNodeState";
import { getImagePhase } from "./getImagePhase";
import { takePendingImageFile } from "./pendingImageFiles/takePendingImageFile";
import { useAssetUrl } from "./useAssetUrl/useAssetUrl";
import { useStoreImageFile } from "./useStoreImageFile/useStoreImageFile";

export function ImageFlowNode({
  id,
  data,
  dragging,
  outHandle,
}: {
  id: string;
  data: Record<string, unknown>;
  dragging?: boolean;
  outHandle: string;
}) {
  const { storing, storeError, handleFiles } = useStoreImageFile(id);
  const { media } = getImageNodeState(data);
  const image = media && isImageMediaRef(media) ? media : null;
  const { src, blobPending, hasBlob } = useAssetUrl(image?.assetId);
  const isWired =
    useNodeConnections({ handleType: "source", handleId: outHandle }).length >
    0;

  useEffect(() => {
    const pending = takePendingImageFile(id);
    if (pending) {
      handleFiles([pending]);
    }
  }, [id, handleFiles]);

  const phase = getImagePhase({
    storing,
    storeError,
    hasRef: image !== null,
    blobPending,
    hasBlob,
  });
  const nodeState = getImageNodeState(phase);
  usePublishNodeState(id, nodeState);

  const errorMessage =
    storeError ??
    (phase === "error" ? "Image data missing — pick again" : undefined);

  const namingState = useNodeName(id, "image", data);
  const naming = namingState.titleProps;
  const helpText =
    typeof data.helpText === "string" ? data.helpText : undefined;

  return (
    <ImageNode
      errorMessage={errorMessage}
      headerActions={<NodeCloseButton />}
      hint={helpText}
      lifted={dragging}
      meta={
        image
          ? {
              name: image.name,
              width: image.width,
              height: image.height,
              size: image.size,
            }
          : undefined
      }
      naming={{
        ...naming,
        nameAction: (
          <NodeNameSparkle
            canName={image !== null && hasBlob}
            hasSource
            input="image"
            isPending={namingState.isNaming}
            nodeId={id}
            onRequest={() =>
              image && namingState.requestName({ imageAssetId: image.assetId })
            }
          />
        ),
      }}
      onFiles={handleFiles}
      phase={phase}
      src={src}
      state={nodeState}
      statusLabel={getImageNodeBadge(nodeState)}
      title={naming.kind}
    >
      <Node.OutputRow
        {...DATATYPE_SOCKETS.image}
        handleId={outHandle}
        label="Image"
        socketState={socketStateForRow({ isRunning: false, isWired })}
      />
    </ImageNode>
  );
}
