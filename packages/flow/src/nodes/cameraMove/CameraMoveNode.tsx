import {
  CAMERA_MOVE_DESCRIPTION,
  type CameraMoveChangeOptions,
  CameraMoveEditor,
  type CameraMoves,
  DEFAULT_CAMERA_MOVE_LENGTH,
  DEFAULT_CAMERA_MOVES,
  MovePresetMenu,
  Node,
  readCameraMoves,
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
import {
  $playingScene,
  claimAutoPlay,
  pauseScene,
  playScene,
} from "@/stores/flowPlayingScene";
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
import {
  CAMERA_MOVE_FIELDS,
  CAMERA_MOVE_INVALID_TEXT,
  CAMERA_MOVE_KIND,
} from "./constants";
import type { CameraMoveNodeConfig } from "./types";

/**
 * A camera that turns and zooms in place, keyed on a timeline and written as
 * timed camera directions. The move lives in the node's own data and is its output, so
 * there is nothing to run. An image wired in is only previewed.
 */
export function CameraMoveNode({
  id,
  data,
  dragging,
  config,
}: {
  id: string;
  data: Record<string, unknown>;
  dragging?: boolean;
  config: CameraMoveNodeConfig;
}) {
  const history = useCanvasHistory();
  const updateData = useUpdateNodeData(id, mergeNodeDataPatch);
  const naming = useNodeName(id, CAMERA_MOVE_KIND, data).titleProps;
  const stored = readCameraMoves(data);
  const camera = stored?.camera ?? DEFAULT_CAMERA_MOVES;
  const length = stored?.length ?? DEFAULT_CAMERA_MOVE_LENGTH;
  const nodeState = stored === undefined ? "error" : "complete";
  usePublishNodeState(id, nodeState);

  const playing = useStoreSlice($playingScene, (current) => current === id);
  // A card that leaves while it plays frees the one playing slot.
  React.useEffect(() => () => pauseScene(id), [id]);
  // Moves it cannot trust do not play: the slot goes to a card that can.
  const invalid = stored === undefined;
  React.useEffect(() => {
    if (invalid) {
      pauseScene(id);
    }
  }, [invalid, id]);
  const onPlayingChange = React.useCallback(
    (next: boolean) => (next ? playScene(id) : pauseScene(id)),
    [id]
  );
  const onAutoPlay = React.useCallback(() => claimAutoPlay(id), [id]);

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
    patch: { camera?: CameraMoves; length?: number },
    options?: CameraMoveChangeOptions
  ) => {
    history.record(
      label,
      () =>
        updateData({
          ...(patch.camera === undefined
            ? {}
            : { camera: structuredClone(patch.camera) }),
          ...(patch.length === undefined ? {} : { length: patch.length }),
        }),
      {
        scope: fieldScope(id, CAMERA_MOVE_FIELDS),
        // Typing a target arrives as many writes; they undo as one.
        ...(options?.transient === true
          ? { coalesceKey: `${id}:cameraMoveTarget` }
          : {}),
      }
    );
  };

  return (
    <Node className="w-[30rem]" lifted={dragging} state={nodeState}>
      <Node.Header>
        <Node.Status
          hint={CAMERA_MOVE_DESCRIPTION}
          label={nodeState === "complete" ? "COMPLETE" : "INVALID"}
        />
        <Node.Title {...naming} />
        <Node.HeaderActions>
          <MovePresetMenu
            disabled={stored === undefined}
            length={length}
            onApply={(keyframes, preset) =>
              write(`Camera move preset: ${preset.label}`, {
                camera: { version: 2, keyframes },
              })
            }
          />
          <Node.Action
            aria-label="Reset camera move"
            onClick={() =>
              write("Reset camera move", {
                camera: DEFAULT_CAMERA_MOVES,
                length: DEFAULT_CAMERA_MOVE_LENGTH,
              })
            }
            title="Reset to Pan right on a 5-second shot"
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
          label="Start image"
          shape="diamond"
          socketState={socketStateForRow({
            isRunning: false,
            isWired: imageEdge !== undefined,
          })}
          subtype="raster"
          wiredValue={image?.name}
        >
          <p className="flex h-(--node-row-line) items-center text-meta text-muted-foreground">
            Optional. Wire the start image to preview the moves on it.
          </p>
        </Node.Row>
      </Node.Section>

      <Node.Section className="nodrag nopan">
        {stored === undefined ? (
          <Node.StatusPanel tone="danger">
            {CAMERA_MOVE_INVALID_TEXT}
          </Node.StatusPanel>
        ) : null}
        <CameraMoveEditor
          // Moves it cannot trust stay as stored until Reset replaces them.
          disabled={stored === undefined}
          imageAspect={
            image === null || image.height === 0
              ? undefined
              : image.width / image.height
          }
          imageUrl={src}
          length={length}
          onAutoPlay={onAutoPlay}
          onChange={(next, options) =>
            write("Edit camera move", { camera: next }, options)
          }
          onGestureEnd={() => history.breakCoalescing()}
          onLengthChange={(next) =>
            write("Camera move length", { length: next })
          }
          onPlayingChange={onPlayingChange}
          playing={playing}
          value={camera}
        />
      </Node.Section>

      <Node.Section>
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
