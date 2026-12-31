import { Node } from "@splayflo/uikit";
import { useNodeConnections, useReactFlow } from "@xyflow/react";
import * as React from "react";
import { NodeCloseButton } from "@/editor/components/NodeCloseButton/NodeCloseButton";
import {
  useCanvasWriterStatus,
  useFlowLeavePreparation,
} from "@/editor/FlowPersistenceContext";
import { READ_ONLY_CANVAS_ERROR } from "@/nodes/llm/constants";
import { getMediaStoreError } from "@/nodes/media/getMediaStoreError";
import { MODEL_VIEW_STATE_LABELS } from "@/nodes/modelView/constants";
import { getModelViewNodeState } from "@/nodes/modelView/getModelViewNodeState";
import { ModelViewCard } from "@/nodes/modelView/ModelViewCard";
import { readModelViewData } from "@/nodes/modelView/readModelViewData";
import { useModelStage } from "@/nodes/modelView/useModelStage";
import { useFlowStorage } from "@/storage/FlowStorageContext";
import { $flowMediaImports } from "@/stores/flowMediaImports";
import type { NodeRunOutcome } from "@/stores/flowNodeRunners";
import { isRecord } from "@/utils/isRecord";
import { useNodeName } from "@/utils/useNodeName/useNodeName";
import { usePublishNodeState } from "@/utils/usePublishNodeState/usePublishNodeState";
import { useRegisterNodeRunner } from "@/utils/useRegisterNodeRunner/useRegisterNodeRunner";
import { useStoreSlice } from "@/utils/useStoreSlice/useStoreSlice";
import { mergeNodeDataPatch } from "@/utils/useUpdateNodeData/mergeNodeDataPatch";
import { useUpdateNodeData } from "@/utils/useUpdateNodeData/useUpdateNodeData";
import { OBJECT3D_KIND, OBJECT3D_MESSAGES } from "./constants";
import { Object3dDropzone } from "./Object3dDropzone";
import { storeModelFile } from "./storeModelFile";
import type { Object3dNodeConfig } from "./types";

/**
 * A model file on the canvas: Model View's stage and View over a file the
 * node holds itself, with the file on its Model output.
 */
export function Object3dNode({
  id,
  data,
  dragging,
  config,
}: {
  id: string;
  data: Record<string, unknown>;
  dragging: boolean;
  config: Object3dNodeConfig;
}) {
  const reactFlow = useReactFlow();
  const updateData = useUpdateNodeData(id, mergeNodeDataPatch);
  const owner = useCanvasWriterStatus() === "owner";
  const preparation = useFlowLeavePreparation();
  const { media } = useFlowStorage();
  const model = readModelViewData(data).model;
  const modelWired =
    useNodeConnections({
      handleType: "source",
      handleId: config.modelOutHandle,
    }).length > 0;
  const viewWired =
    useNodeConnections({
      handleType: "source",
      handleId: config.viewOutHandle,
    }).length > 0;

  const { view, stage } = useModelStage({
    id,
    data,
    owner,
    shown: model,
    emptyStatus: null,
    render: config.renderModelView,
  });

  // A file dropped on the canvas is stored by the importer; one dropped or
  // picked on the card, here.
  const importing = useStoreSlice($flowMediaImports, (ids) => ids.has(id));
  const [storing, setStoring] = React.useState(false);
  const takeFile = async (file: File) => {
    const finish = preparation?.begin("the 3D Object file import");
    if (finish === null) {
      return;
    }
    setStoring(true);
    try {
      const stored = await storeModelFile({ file, put: media.put });
      updateData({ model: stored.model });
    } catch (error) {
      const message = `${file.name}: ${getMediaStoreError(error)}`;
      config.notify?.(message);
      finish?.(new Error(message));
    } finally {
      setStoring(false);
      finish?.();
    }
  };

  // The runner draws the View a cascade asks for; there is nothing to fetch.
  const handleRun = async (): Promise<NodeRunOutcome> => {
    if (!owner) {
      return { ok: false, error: READ_ONLY_CANVAS_ERROR };
    }
    const node = reactFlow.getNode(id);
    const now = readModelViewData(
      node !== undefined && isRecord(node.data) ? node.data : {}
    );
    if (now.model === null) {
      return { ok: false, error: OBJECT3D_MESSAGES.noFile };
    }
    const drawn = await view.draw({
      model: now.model,
      view: now.view,
      look: now.look,
    });
    return drawn.ok ? { ok: true } : drawn;
  };
  useRegisterNodeRunner(id, handleRun);

  const nodeState = getModelViewNodeState({
    wired: model !== null,
    model,
    viewCurrent: view.current,
  });
  usePublishNodeState(id, nodeState);

  const naming = useNodeName(id, OBJECT3D_KIND, data).titleProps;

  return (
    <ModelViewCard
      empty={
        model === null ? (
          <Object3dDropzone
            disabled={!owner}
            onFile={(file) => {
              // biome-ignore lint/complexity/noVoid: the card shows the outcome; a failure goes to notify
              void takeFile(file);
            }}
            storing={storing || importing}
          />
        ) : undefined
      }
      file={model}
      headerActions={<NodeCloseButton />}
      headerLabel={MODEL_VIEW_STATE_LABELS[nodeState]}
      lifted={dragging}
      modelHandle={config.modelOutHandle}
      modelWired={modelWired}
      nodeState={nodeState}
      outHandle={config.viewOutHandle}
      outputWired={viewWired}
      stage={stage}
      title={<Node.Title {...naming} />}
    />
  );
}
