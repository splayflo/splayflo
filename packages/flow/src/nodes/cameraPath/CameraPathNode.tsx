import { type CameraPath, cameraControlDurations } from "@splayflo/models";
import {
  type CameraPathChangeOptions,
  CameraPathEditor,
  CameraPresetMenu,
  Node,
} from "@splayflo/uikit";
import { RotateCcw } from "@splayflo/uikit/icons";
import { useNodeConnections, useNodesData } from "@xyflow/react";
import * as React from "react";
import { isImageMediaRef } from "@/assets/isImageMediaRef";
import { toMediaRef } from "@/assets/toMediaRef";
import { useCanvasHistory } from "@/canvasHistory/CanvasHistoryContext";
import { fieldScope } from "@/canvasHistory/scopePresets";
import { NodeCloseButton } from "@/editor/components/NodeCloseButton/NodeCloseButton";
import { useAssetUrl } from "@/nodes/image/useAssetUrl/useAssetUrl";
import { DATATYPE_SOCKETS } from "@/registry/datatypeSockets.constants";
import { $flowLlmCompletions } from "@/stores/flowLlmCompletions";
import { $flowRuns } from "@/stores/flowRuns";
import { isRecord } from "@/utils/isRecord";
import { pickRecordKeys } from "@/utils/pickRecordKeys";
import { shallowEqualRecords } from "@/utils/shallowEqualRecords";
import { socketStateForRow } from "@/utils/socketStateForRow";
import { useNodeName } from "@/utils/useNodeName/useNodeName";
import { usePublishNodeState } from "@/utils/usePublishNodeState/usePublishNodeState";
import { useStoreSlice } from "@/utils/useStoreSlice/useStoreSlice";
import { mergeNodeDataPatch } from "@/utils/useUpdateNodeData/mergeNodeDataPatch";
import { useUpdateNodeData } from "@/utils/useUpdateNodeData/useUpdateNodeData";
import { DEFAULT_CAMERA_PATH } from "./constants";
import { readCameraPath } from "./readCameraPath";
import type { CameraPathNodeConfig } from "./types";

const PATH_FIELDS = ["keyframes", "duration"];

/** Every clip length a camera-controls model publishes. */
const DURATIONS = cameraControlDurations();

/**
 * A camera move for a video model's camera controls. The path lives in the
 * node's own data and is its output, so it publishes as it is edited; there
 * is nothing to run. An image wired in only stands on the stage as a preview.
 */
export function CameraPathNode({
  id,
  data,
  dragging,
  config,
}: {
  id: string;
  data: Record<string, unknown>;
  dragging?: boolean;
  config: CameraPathNodeConfig;
}) {
  const history = useCanvasHistory();
  const updateData = useUpdateNodeData(id, mergeNodeDataPatch);
  const naming = useNodeName(id, "cameraPath", data).titleProps;
  const stored = readCameraPath(data);
  const path = stored ?? DEFAULT_CAMERA_PATH;
  const nodeState = stored === undefined ? "error" : "complete";
  usePublishNodeState(id, nodeState);

  const outWired =
    useNodeConnections({ handleType: "source", handleId: config.outHandle })
      .length > 0;
  const textOutWired =
    useNodeConnections({ handleType: "source", handleId: config.textOutHandle })
      .length > 0;
  const imageEdge = useNodeConnections({
    handleType: "target",
    handleId: config.imageHandle,
  })[0];
  const sourceIds = React.useMemo(
    () => (imageEdge === undefined ? [] : [imageEdge.source]),
    [imageEdge]
  );
  const source = useNodesData(sourceIds)[0];
  const runs = useStoreSlice(
    $flowRuns,
    (all) => pickRecordKeys(all, sourceIds),
    shallowEqualRecords
  );
  const completions = useStoreSlice(
    $flowLlmCompletions,
    (all) => pickRecordKeys(all, sourceIds),
    shallowEqualRecords
  );
  const media =
    source !== undefined && isRecord(source.data) && imageEdge !== undefined
      ? toMediaRef(
          config.resolveSourcePayload(
            { id: source.id, data: source.data },
            imageEdge.sourceHandle,
            runs,
            completions
          )
        )
      : undefined;
  const image = media !== undefined && isImageMediaRef(media) ? media : null;
  const { src } = useAssetUrl(image?.assetId);

  const write = (
    label: string,
    next: CameraPath,
    options?: CameraPathChangeOptions
  ) => {
    history.record(
      label,
      () =>
        updateData({
          keyframes: next.keyframes.map((keyframe) => ({ ...keyframe })),
          duration: next.duration,
        }),
      {
        scope: fieldScope(id, PATH_FIELDS),
        // A drag or a slide arrives as many writes; they undo as one.
        ...(options?.transient === true
          ? { coalesceKey: `${id}:cameraPath` }
          : {}),
      }
    );
  };

  return (
    <Node className="w-[30rem]" lifted={dragging} state={nodeState}>
      <Node.Header>
        <Node.Status
          hint="Plans a camera move as a structured path or text directions for a model's prompt."
          label={nodeState === "complete" ? "COMPLETE" : "INVALID"}
        />
        <Node.Title {...naming} />
        <Node.HeaderActions>
          <CameraPresetMenu
            onApply={(keyframes, preset) =>
              write(`Camera preset: ${preset.label}`, {
                keyframes,
                duration: path.duration,
              })
            }
          />
          <Node.Action
            aria-label="Reset camera path"
            onClick={() => write("Reset camera path", DEFAULT_CAMERA_PATH)}
            title="Reset to a still camera"
          >
            <RotateCcw />
          </Node.Action>
          <NodeCloseButton />
        </Node.HeaderActions>
      </Node.Header>

      <Node.Section>
        <Node.Row
          binding={image === null ? "inline" : "wired"}
          handleId={config.imageHandle}
          label="Preview image"
          shape="diamond"
          socketState={socketStateForRow({
            isRunning: false,
            isWired: imageEdge !== undefined,
          })}
          subtype="raster"
          wiredValue={image?.name}
        >
          <p className="flex h-(--node-row-line) items-center text-meta text-muted-foreground">
            Optional. Wire the start image to see it on the stage.
          </p>
        </Node.Row>
      </Node.Section>

      <Node.Section className="nodrag nopan">
        {stored === undefined ? (
          <Node.StatusPanel tone="danger">
            This path is not one fal would take. Reset it or pick a preset.
          </Node.StatusPanel>
        ) : null}
        <CameraPathEditor
          // A path fal would not take stays as stored until Reset or a
          // preset replaces it; editing it here would start from the default.
          disabled={stored === undefined}
          durations={DURATIONS}
          imageAspect={
            image === null || image.height === 0
              ? undefined
              : image.width / image.height
          }
          imageUrl={src}
          onChange={(next, options) => write("Edit camera path", next, options)}
          onGestureEnd={() => history.breakCoalescing()}
          value={path}
        />
      </Node.Section>

      <Node.Section>
        <Node.OutputRow
          {...DATATYPE_SOCKETS.cameraPath}
          handleId={config.outHandle}
          label="Camera path"
          socketState={socketStateForRow({
            isRunning: false,
            isWired: outWired,
          })}
        />
        <Node.OutputRow
          {...DATATYPE_SOCKETS.markdown}
          handleId={config.textOutHandle}
          label="Camera directions"
          socketState={socketStateForRow({
            isRunning: false,
            isWired: textOutWired,
          })}
        />
      </Node.Section>
    </Node>
  );
}
