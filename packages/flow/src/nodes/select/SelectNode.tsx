import {
  ExpandBlock,
  MOTION_MS,
  Node,
  useMotionReduced,
} from "@splayflo/uikit";
import { ArrowUpRight } from "@splayflo/uikit/icons";
import {
  useNodeConnections,
  useNodesData,
  useReactFlow,
  useUpdateNodeInternals,
} from "@xyflow/react";
import { AnimatePresence } from "motion/react";
import * as React from "react";
import { flushSync } from "react-dom";
import { useCanvasHistory } from "@/canvasHistory/CanvasHistoryContext";
import { fieldScope } from "@/canvasHistory/scopePresets";
import { NodeCloseButton } from "@/editor/components/NodeCloseButton/NodeCloseButton";
import { useFlowCanvasId } from "@/editor/FlowCanvasContext";
import { useCanvasWriterStatus } from "@/editor/FlowPersistenceContext";
import { llmHistoryKey } from "@/llmHistory/llmHistoryKey";
import { getSourceLabel } from "@/nodes/getSourceLabel/getSourceLabel";
import { useKeyframeThumbs } from "@/nodes/llm/keyframes/useKeyframeThumbs";
import { SELECT_IN, SELECT_ITEM_PREFIX } from "@/nodes/sequences/constants";
import { DATATYPE_SOCKETS } from "@/registry/datatypeSockets.constants";
import { useOptionalCanvasLease } from "@/storage/CanvasLeaseContext";
import { $flowLlmHistories } from "@/stores/flowLlmHistories";
import { $flowTextEditorHistories } from "@/stores/flowTextEditorHistories";
import { isRecord } from "@/utils/isRecord";
import { pickRecordKeys } from "@/utils/pickRecordKeys";
import { shallowEqualRecords } from "@/utils/shallowEqualRecords";
import { socketStateForRow } from "@/utils/socketStateForRow";
import { useNodeName } from "@/utils/useNodeName/useNodeName";
import { usePublishNodeState } from "@/utils/usePublishNodeState/usePublishNodeState";
import { useRegisterNodeRunner } from "@/utils/useRegisterNodeRunner/useRegisterNodeRunner";
import { useStoreSlice } from "@/utils/useStoreSlice/useStoreSlice";
import { focusSelectSource } from "./focusSelectSource";
import { readSelectPicks } from "./readSelectPicks";
import { SelectGallery } from "./SelectGallery";
import { SelectOutputs } from "./SelectOutputs";
import { selectCandidates } from "./selectCandidates";
import {
  SELECT_SOURCE,
  type SelectNodeData,
  sameSelectSource,
} from "./selectedOutput";
import { selectItemHandle } from "./selectItemHandle";
import { toggleSelectPick } from "./toggleSelectPick";
import type { SelectNodeConfig, SelectPick, SelectSource } from "./types";

export function SelectNode({
  id,
  data,
  dragging,
  config,
}: {
  id: string;
  data: SelectNodeData;
  dragging?: boolean;
  config: SelectNodeConfig;
}) {
  const flow = useReactFlow();
  const cameraDuration = useMotionReduced() ? 0 : MOTION_MS.camera;
  const card = React.useRef<HTMLDivElement>(null);
  const canvasId = useFlowCanvasId();
  const history = useCanvasHistory();
  const writer = useCanvasWriterStatus();
  const lease = useOptionalCanvasLease();
  const canEdit = () =>
    writer === "owner" && (!lease || lease.status.get() === "owner");
  const naming = useNodeName(id, "select", data, canEdit).titleProps;
  const incoming = useNodeConnections({
    handleType: "target",
    handleId: SELECT_IN,
  });
  const outgoing = useNodeConnections({ handleType: "source" });
  const wire = incoming.length === 1 ? incoming[0] : undefined;
  const sourceNode = useNodesData(wire?.source ?? "");
  const source = React.useMemo(
    (): SelectSource | undefined =>
      wire && sourceNode
        ? {
            sourceNodeId: sourceNode.id,
            sourceHandle: wire.sourceHandle ?? null,
          }
        : undefined,
    [sourceNode, wire]
  );
  const keys = source ? [llmHistoryKey(canvasId, source.sourceNodeId)] : [];
  const llm = useStoreSlice(
    $flowLlmHistories,
    (all) => pickRecordKeys(all, keys),
    shallowEqualRecords
  );
  const textEditor = useStoreSlice(
    $flowTextEditorHistories,
    (all) => pickRecordKeys(all, keys),
    shallowEqualRecords
  );
  const picks = React.useMemo(() => readSelectPicks(data), [data]);
  const groups = React.useMemo(
    () =>
      source && sourceNode && isRecord(sourceNode.data)
        ? selectCandidates(
            source,
            config.resolveSourceCollection(
              { id: sourceNode.id, data: sourceNode.data },
              source.sourceHandle,
              { llm, textEditor },
              canvasId
            ),
            picks,
            sourceNode.data.kind === "llmImage"
          )
        : [],
    [source, sourceNode, config, llm, textEditor, canvasId, picks]
  );
  const candidates = groups.flatMap((group) => group.candidates);
  const candidateKeys = candidates.map((candidate) => candidate.socketKey);
  const selectedKeys = new Set(picks.map((pick) => pick.socketKey));
  const captures = [...candidates, ...picks]
    .filter((pick) => pick.item.capturePosition !== undefined)
    .map((pick) => pick.item.payload.assetId);
  const [refreshPreviews, retryPreviews] = React.useReducer(
    (count: number) => count + 1,
    0
  );
  const urls = useKeyframeThumbs(
    [...candidates, ...picks].map((pick) => pick.item.payload.assetId),
    captures,
    refreshPreviews
  );
  const unavailable = picks.some((pick) => !sameSelectSource(source, pick));
  const hasAvailable = picks.some((pick) => sameSelectSource(source, pick));
  const nodeState = hasAvailable
    ? "complete"
    : unavailable || incoming.length > 1
      ? "error"
      : "idle";
  usePublishNodeState(id, nodeState);

  const publishSource = React.useCallback(
    (next: SelectSource | undefined) => {
      const patch: SelectNodeData = { [SELECT_SOURCE]: next };
      flow.updateNodeData(id, patch);
    },
    [flow, id]
  );
  React.useLayoutEffect(() => {
    if (!sameSelectSource(data[SELECT_SOURCE], source)) {
      publishSource(source);
    }
  }, [data, source, publishSource]);

  const run = React.useCallback(async () => {
    const edges = flow
      .getEdges()
      .filter((edge) => edge.target === id && edge.targetHandle === SELECT_IN);
    const [edge] = edges;
    const live =
      edges.length === 1 && edge && flow.getNode(edge.source)
        ? { sourceNodeId: edge.source, sourceHandle: edge.sourceHandle ?? null }
        : undefined;
    const current = flow.getNode(id)?.data;
    if (!current) {
      return { ok: false, error: "Select is unavailable." };
    }
    const state: SelectNodeData = current;
    if (!sameSelectSource(state[SELECT_SOURCE], live)) {
      flushSync(() => publishSource(live));
    }
    return readSelectPicks(state).some((pick) => sameSelectSource(pick, live))
      ? { ok: true }
      : { ok: false, error: "Choose images from the connected source." };
  }, [id, flow, publishSource]);
  useRegisterNodeRunner(id, run);

  const wired = new Set(outgoing.map((edge) => edge.sourceHandle));
  const handles = new Set(
    picks.map((pick) => selectItemHandle(pick.socketKey))
  );
  const detached = [...wired].filter(
    (handle): handle is string =>
      typeof handle === "string" &&
      handle.startsWith(SELECT_ITEM_PREFIX) &&
      !handles.has(handle)
  );
  const socketLayout = JSON.stringify([
    groups.map((group) => [group.key, group.candidates.length]),
    [...handles],
    detached,
  ]);
  const updateInternals = useUpdateNodeInternals();
  React.useLayoutEffect(() => {
    if (socketLayout) {
      updateInternals(id);
    }
  }, [id, updateInternals, socketLayout]);

  function edit(
    label: string,
    change: (previous: readonly SelectPick[]) => SelectPick[]
  ) {
    if (!canEdit()) {
      return;
    }
    history.record(
      label,
      () =>
        flow.updateNodeData(id, (node) =>
          canEdit() ? { picks: change(readSelectPicks(node.data)) } : {}
        ),
      { scope: fieldScope(id, ["picks"]) }
    );
  }
  function toggle(pick: SelectPick) {
    edit("Change selected images", (previous) =>
      toggleSelectPick(previous, pick, candidateKeys)
    );
  }
  function move(key: string, delta: number) {
    edit("Reorder selected images", (previous) => {
      const next = [...previous];
      const at = next.findIndex((pick) => pick.socketKey === key);
      const picked = next[at];
      if (!picked || at + delta < 0 || at + delta >= next.length) {
        return next;
      }
      next.splice(at, 1);
      next.splice(at + delta, 0, picked);
      return next;
    });
  }

  function goToSource(key?: string) {
    if (source) {
      return focusSelectSource(
        flow,
        card.current,
        source.sourceNodeId,
        cameraDuration,
        key
      );
    }
  }
  return (
    <Node className="w-80" lifted={dragging} ref={card} state={nodeState}>
      <Node.Header>
        <Node.Status
          hint="Choose images individually or send an ordered collection."
          label={unavailable ? "SOURCE CHANGED" : ""}
        />
        <Node.Title {...naming} />
        <Node.HeaderActions>
          <NodeCloseButton canDelete={canEdit} disabled={writer !== "owner"} />
        </Node.HeaderActions>
      </Node.Header>
      <Node.Section>
        <Node.Row
          {...DATATYPE_SOCKETS.image}
          binding="wired"
          emptyHint="Connect an image or image collection."
          handleId={SELECT_IN}
          isConnectable={writer === "owner"}
          label="Images"
          required
          socketState={socketStateForRow({
            isRunning: false,
            isWired: Boolean(wire),
          })}
          wiredValue={
            sourceNode
              ? getSourceLabel(sourceNode, wire?.sourceHandle)
              : undefined
          }
        />
        <AnimatePresence initial={false}>
          {captures.some((assetId) => !urls.has(assetId)) && (
            <ExpandBlock key="retry-previews">
              <Node.Action onClick={retryPreviews} shape="text">
                Retry previews
              </Node.Action>
            </ExpandBlock>
          )}
          {source && (
            <ExpandBlock key="source">
              <Node.Action onClick={() => goToSource()} shape="text">
                <ArrowUpRight aria-hidden />
                Go to source
              </Node.Action>
            </ExpandBlock>
          )}
          {incoming.length > 1 && (
            <ExpandBlock key="invalid">
              <p className="text-destructive text-meta">
                Connect one image source.
              </p>
            </ExpandBlock>
          )}
        </AnimatePresence>
      </Node.Section>
      <SelectGallery
        groups={groups}
        locked={writer !== "owner"}
        onGoToPrompt={
          sourceNode?.data.kind === "llmImage" ? goToSource : undefined
        }
        selectedKeys={selectedKeys}
        toggle={toggle}
        urls={urls}
      />
      <SelectOutputs
        detached={detached}
        locked={writer !== "owner"}
        move={move}
        onSettled={() => updateInternals(id)}
        picks={picks}
        source={source}
        toggle={toggle}
        unavailable={unavailable}
        urls={urls}
        wired={wired}
      />
    </Node>
  );
}
