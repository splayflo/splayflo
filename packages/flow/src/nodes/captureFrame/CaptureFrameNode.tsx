import { ExpandBlock, Node, VersionPicker } from "@splayflo/uikit";
import { useNodeConnections, useNodesData, useReactFlow } from "@xyflow/react";
import { AnimatePresence } from "motion/react";
import * as React from "react";
import type { Map as YMap } from "yjs";
import type { MediaRef } from "@/assets/types";
import { NODES_MAP } from "@/canvasDoc/canvasDocLayout";
import { useCanvasDoc } from "@/canvasDoc/useCanvasDoc";
import { NodeCloseButton } from "@/editor/components/NodeCloseButton/NodeCloseButton";
import { useFlowCanvasId } from "@/editor/FlowCanvasContext";
import {
  useCanvasWriterStatus,
  useFlowLeavePreparation,
  useFlowWorkBlocked,
} from "@/editor/FlowPersistenceContext";
import { appendLlmHistoryVersion } from "@/llmHistory/appendLlmHistoryVersion";
import { createEmptyLlmHistory } from "@/llmHistory/createEmptyLlmHistory";
import { useAssetUrl } from "@/nodes/image/useAssetUrl/useAssetUrl";
import type { ResolveSourcePayloadFn } from "@/nodes/llm/resolveLlmSocketValue/resolveLlmSocketValue";
import { useLlmHistory } from "@/nodes/llm/useLlmHistory/useLlmHistory";
import { DATATYPE_SOCKETS } from "@/registry/datatypeSockets.constants";
import { useOptionalCanvasLease } from "@/storage/CanvasLeaseContext";
import { useFlowStorage } from "@/storage/FlowStorageContext";
import { socketStateForRow } from "@/utils/socketStateForRow";
import { useNodeName } from "@/utils/useNodeName/useNodeName";
import { usePublishNodeState } from "@/utils/usePublishNodeState/usePublishNodeState";
import { useStoreSlice } from "@/utils/useStoreSlice/useStoreSlice";
import { CaptureVideoPreview } from "./CaptureVideoPreview";
import { captureVersionOptions } from "./captureVersionOptions";
import {
  CAPTURE_FRAME_IN,
  CAPTURE_FRAME_KIND,
  CAPTURE_FRAME_OPERATION,
  CAPTURE_FRAME_OUT,
  CAPTURE_FRAME_TITLE,
  CAPTURE_POSITION_SETTING,
} from "./constants";
import { documentHasCaptureWire } from "./documentHasCaptureWire";
import { encodeCaptureFrame } from "./encodeCaptureFrame";
import { readCaptureFrameInput } from "./readCaptureFrameInput";

export type CaptureFrameConfig = {
  resolveSourcePayload: ResolveSourcePayloadFn;
  notify: (message: string) => void;
  onInspectSavedMedia?: (ref: MediaRef) => void;
};

export function CaptureFrameNode({
  id,
  data,
  dragging,
  config,
}: {
  id: string;
  data: Record<string, unknown>;
  dragging: boolean;
  config: CaptureFrameConfig;
}) {
  const flow = useReactFlow();
  const canvasDoc = useCanvasDoc();
  const document = useStoreSlice(canvasDoc.$doc, (value) => value);
  const canvasId = useFlowCanvasId();
  const lease = useOptionalCanvasLease();
  const owner = useCanvasWriterStatus() === "owner";
  const preparation = useFlowLeavePreparation();
  const blocked = useFlowWorkBlocked();
  const { media } = useFlowStorage();
  const incoming = useNodeConnections({ handleType: "target" });
  const outgoing = useNodeConnections({
    handleType: "source",
    handleId: CAPTURE_FRAME_OUT,
  });
  const upstream = useNodesData(incoming.map((edge) => edge.source));
  const wires = incoming.map((wire) => ({ ...wire, id: wire.edgeId }));
  const input = readCaptureFrameInput(
    wires,
    (nodeId) => upstream.find((node) => node.id === nodeId),
    config.resolveSourcePayload
  );
  const subscribeToDocument = React.useCallback(
    (notify: () => void) => {
      document?.on("afterTransaction", notify);
      return () => document?.off("afterTransaction", notify);
    },
    [document]
  );
  const connectionReady = React.useSyncExternalStore(
    subscribeToDocument,
    () => document === null || documentHasCaptureWire(document, id, wires[0])
  );
  const source = useAssetUrl(input?.video.assetId, true);
  const alive = React.useRef(false);
  const captureInFlight = React.useRef(false);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string>();

  React.useLayoutEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  function canEdit() {
    return (
      alive.current &&
      owner &&
      lease?.status.get() === "owner" &&
      !preparation?.isBlocked()
    );
  }

  const naming = useNodeName(id, CAPTURE_FRAME_KIND, data, canEdit).titleProps;
  const history = useLlmHistory({
    canvasId,
    nodeId: id,
    modality: "image",
    notify: config.notify,
    onProjectMedia: (selected) => {
      if (alive.current && flow.getNode(id)?.data.kind === CAPTURE_FRAME_KIND) {
        flow.updateNodeData(id, {
          media: selected?.kind === "image" ? selected : null,
        });
      }
    },
  });
  const selectedMedia = history.selectedVersion?.media;
  const selected = selectedMedia?.kind === "image" ? selectedMedia : undefined;
  const still = useAssetUrl(selected?.assetId, true);
  const state = selected ? "complete" : "idle";
  usePublishNodeState(id, state);

  async function capture(video: HTMLVideoElement) {
    if (
      !(input && lease && canEdit()) ||
      captureInFlight.current ||
      history.isSelecting ||
      !history.isHydrated ||
      history.unreadableReason
    ) {
      return;
    }
    const doc = canvasDoc.$doc.get();
    const nodeMap = doc?.getMap<YMap<unknown>>(NODES_MAP);
    const incarnation = nodeMap?.get(id);
    const current = () => {
      if (
        !canEdit() ||
        canvasDoc.$doc.get() !== doc ||
        flow.getNode(id)?.data.kind !== CAPTURE_FRAME_KIND
      ) {
        return false;
      }
      const connections = flow.getEdges().filter((wire) => wire.target === id);
      if (doc) {
        if (
          !incarnation ||
          nodeMap?.get(id) !== incarnation ||
          !documentHasCaptureWire(doc, id, connections[0])
        ) {
          return false;
        }
      }
      return (
        readCaptureFrameInput(
          connections,
          flow.getNode,
          config.resolveSourcePayload
        )?.key === input.key
      );
    };
    if (!current()) {
      setError(
        "The video connection changed. Try Capture again when the new preview is ready."
      );
      return;
    }

    captureInFlight.current = true;
    setSaving(true);
    setError(undefined);
    const versionId = crypto.randomUUID();
    const startedAt = Date.now();
    try {
      video.pause();
      const { blob, width, height, position } = await encodeCaptureFrame(video);
      if (!current()) {
        return;
      }
      const assetId = await media.put(blob);
      if (!current()) {
        return;
      }
      const updatedAt = Date.now();
      await lease.histories.update("llm", id, (record) => {
        if (!current()) {
          return null;
        }
        return appendLlmHistoryVersion(
          record ?? createEmptyLlmHistory(canvasId, id, updatedAt),
          {
            id: versionId,
            text: "",
            startedAt,
            finishedAt: updatedAt,
            updatedAt,
            media: {
              assetId,
              kind: "image",
              mime: blob.type,
              size: blob.size,
              name: CAPTURE_FRAME_OPERATION,
              width,
              height,
            },
            gen: {
              modelRef: CAPTURE_FRAME_OPERATION,
              modelName: CAPTURE_FRAME_TITLE,
              operation: CAPTURE_FRAME_OPERATION,
              modality: "image",
              mock: false,
              settings: {},
              operationSettings: [
                {
                  key: CAPTURE_POSITION_SETTING,
                  value: position,
                  origin: "explicit",
                },
              ],
            },
          }
        ).record;
      });
    } catch (reason) {
      if (current()) {
        setError(
          reason instanceof Error
            ? reason.message
            : "Could not save this capture. Try again."
        );
      }
    } finally {
      captureInFlight.current = false;
      if (alive.current) {
        setSaving(false);
      }
    }
  }

  const status = history.unreadableReason ?? error;
  const sourceUnavailable = Boolean(
    input && !source.blobPending && !source.hasBlob
  );
  const stillUnavailable = Boolean(
    selected && !still.blobPending && !still.hasBlob
  );

  return (
    <Node className="w-80" lifted={dragging} state={state}>
      <Node.Header>
        <Node.Status />
        <Node.Title {...naming} />
        <Node.HeaderActions>
          <NodeCloseButton canDelete={canEdit} disabled={!owner} />
        </Node.HeaderActions>
      </Node.Header>
      <Node.Section>
        <Node.Row
          {...DATATYPE_SOCKETS.video}
          binding="wired"
          emptyHint="Connect one video."
          handleId={CAPTURE_FRAME_IN}
          isConnectable={owner}
          label="Video"
          required
          socketState={socketStateForRow({
            isRunning: false,
            isWired: incoming.length > 0,
          })}
          wiredValue={input?.video.name}
        />
        <AnimatePresence initial={false}>
          {source.src && input ? (
            <ExpandBlock key="preview">
              <CaptureVideoPreview
                disabled={
                  !owner ||
                  blocked ||
                  !connectionReady ||
                  saving ||
                  history.isSelecting ||
                  !history.isHydrated ||
                  Boolean(history.unreadableReason)
                }
                key={input.video.assetId}
                onCapture={capture}
                saving={saving}
                src={source.src}
              />
            </ExpandBlock>
          ) : (
            <ExpandBlock key="source-status">
              <output className="text-meta text-muted-foreground">
                {input
                  ? sourceUnavailable
                    ? "Video is unavailable."
                    : "Loading video…"
                  : incoming.length
                    ? "Waiting for one readable video."
                    : "Connect a video to capture a frame."}
              </output>
              {sourceUnavailable && (
                <Node.Action onClick={source.retry} shape="text">
                  Retry video
                </Node.Action>
              )}
              <Node.Action disabled shape="text">
                {saving ? "Saving…" : "Capture"}
              </Node.Action>
            </ExpandBlock>
          )}
        </AnimatePresence>
      </Node.Section>
      <AnimatePresence initial={false}>
        {status && (
          <ExpandBlock key="capture-error">
            <Node.Section className="pt-0">
              <Node.StatusPanel tone="warning">{status}</Node.StatusPanel>
            </Node.Section>
          </ExpandBlock>
        )}
      </AnimatePresence>
      <Node.Section>
        <Node.OutputRow
          {...DATATYPE_SOCKETS.image}
          handleId={CAPTURE_FRAME_OUT}
          isConnectable={owner}
          label="Image"
          socketState={socketStateForRow({
            isRunning: false,
            isWired: outgoing.length > 0,
          })}
        />
        <AnimatePresence initial={false}>
          {selected && (
            <ExpandBlock key="still">
              {still.src ? (
                <img
                  alt="Captured frame"
                  className="aspect-video w-full rounded-field bg-black object-contain"
                  draggable={false}
                  height={selected.height}
                  src={still.src}
                  width={selected.width}
                />
              ) : (
                <output className="text-meta text-muted-foreground">
                  {stillUnavailable
                    ? "Captured image is unavailable."
                    : "Loading captured image…"}
                </output>
              )}
              {stillUnavailable && (
                <Node.Action onClick={still.retry} shape="text">
                  Retry still
                </Node.Action>
              )}
            </ExpandBlock>
          )}
        </AnimatePresence>
      </Node.Section>
      <AnimatePresence initial={false}>
        {history.selectedVersion && history.history && (
          <ExpandBlock key="history">
            <Node.Footer>
              <VersionPicker
                disabled={!owner || blocked || saving || history.isSelecting}
                onChange={(value) => {
                  if (typeof value === "string" && canEdit()) {
                    history.selectVersion(value).catch(() => undefined);
                  }
                }}
                onDelete={(value) => {
                  if (typeof value === "string" && canEdit()) {
                    history.deleteVersion(value).catch(() => undefined);
                  }
                }}
                value={history.selectedVersion.id}
                versions={captureVersionOptions(history.history.versions)}
              />
            </Node.Footer>
          </ExpandBlock>
        )}
      </AnimatePresence>
    </Node>
  );
}
