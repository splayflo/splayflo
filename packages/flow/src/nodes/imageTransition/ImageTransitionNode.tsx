import {
  createImageTransitionScene,
  ImageTransitionCard,
  type ImageTransitionEdit,
  type ImageTransitionScene,
  type NodeState,
  reconcileImageTransitionScene,
} from "@splayflo/uikit";
import {
  useNodeConnections,
  useNodesData,
  useReactFlow,
  useStore,
} from "@xyflow/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useCanvasDoc } from "@/canvasDoc/useCanvasDoc";
import { useCanvasHistory } from "@/canvasHistory/CanvasHistoryContext";
import { fieldScope, STRUCTURE_SCOPE } from "@/canvasHistory/scopePresets";
import { useObjectHistoryBinding } from "@/canvasHistory/useObjectHistoryBinding";
import { NodeCloseButton } from "@/editor/components/NodeCloseButton/NodeCloseButton";
import { useCanvasWriterStatus } from "@/editor/FlowPersistenceContext";
import {
  type ObserveRenderWrites,
  useTransientCanvasRun,
} from "@/editor/useTransientCanvasRun";
import { mergeWires } from "@/nodes/merge/mergeWires";
import { mergeWiresEqual } from "@/nodes/merge/mergeWiresEqual";
import { RENDER_PROGRESS_INTERVAL_MS } from "@/nodes/parallaxScene/constants";
import { useOptionalCanvasLease } from "@/storage/CanvasLeaseContext";
import { useFlowStorage } from "@/storage/FlowStorageContext";
import { $flowLlmCompletions } from "@/stores/flowLlmCompletions";
import type { NodeRunOutcome } from "@/stores/flowNodeRunners";
import { $flowRuns } from "@/stores/flowRuns";
import { downloadBlob } from "@/utils/downloadBlob/downloadBlob";
import { pickRecordKeys } from "@/utils/pickRecordKeys";
import { shallowEqualRecords } from "@/utils/shallowEqualRecords";
import { useNodeName } from "@/utils/useNodeName/useNodeName";
import { usePublishNodeState } from "@/utils/usePublishNodeState/usePublishNodeState";
import { useRegisterNodeRunner } from "@/utils/useRegisterNodeRunner/useRegisterNodeRunner";
import { useStoreSlice } from "@/utils/useStoreSlice/useStoreSlice";
import { mergeNodeDataPatch } from "@/utils/useUpdateNodeData/mergeNodeDataPatch";
import { useUpdateNodeData } from "@/utils/useUpdateNodeData/useUpdateNodeData";
import { imageTransitionPlanFromCanvas } from "./imageTransitionPlanFromCanvas";
import { orderImageTransitionEdges } from "./orderImageTransitionEdges";
import { readImageTransitionData } from "./readImageTransitionData";
import { renderImageTransition } from "./renderImageTransition";
import type { ImageTransitionNodeConfig } from "./types";
import { useImageTransitionSources } from "./useImageTransitionSources";

type Wanted = { frames: boolean; video: boolean };
type Inflight = {
  key: string;
  controller: AbortController;
  promise: Promise<NodeRunOutcome>;
};

/** Local render node: edits never submit a render or replace the last good file. */
export function ImageTransitionNode({
  id,
  data,
  dragging,
  config,
}: {
  id: string;
  data: Record<string, unknown>;
  dragging?: boolean;
  config: ImageTransitionNodeConfig;
}) {
  const flow = useReactFlow();
  const { media } = useFlowStorage();
  const history = useCanvasHistory();
  const update = useUpdateNodeData(id, mergeNodeDataPatch);
  const writer = useCanvasWriterStatus();
  const lease = useOptionalCanvasLease();
  const writerRef = useRef(writer);
  writerRef.current = writer;
  const mounted = useRef(true);
  const isOwner = useCallback(
    () =>
      mounted.current &&
      (lease ? lease.status.get() : writerRef.current) === "owner",
    [lease]
  );
  const doc = useCanvasDoc();
  const objectHistory = useMemo(
    () => doc.objectHistory(`${id}:scene`),
    [doc, id]
  );
  const undo = useObjectHistoryBinding(objectHistory);
  const naming = useNodeName(id, "imageTransition", data).titleProps;
  const wires = useStore(
    (store) =>
      mergeWires(store.edges, id, config.inHandle, (source) =>
        store.nodeLookup.has(source)
      ),
    mergeWiresEqual
  );
  const ids = useMemo(
    () => [...new Set(wires.map((wire) => wire.source))],
    [wires]
  );
  const sourceNodes = useNodesData(ids);
  const runs = useStoreSlice(
    $flowRuns,
    (all) => pickRecordKeys(all, ids),
    shallowEqualRecords
  );
  const completions = useStoreSlice(
    $flowLlmCompletions,
    (all) => pickRecordKeys(all, ids),
    shallowEqualRecords
  );
  const stored = useMemo(() => readImageTransitionData(data), [data]);
  const model = useMemo(
    () =>
      imageTransitionPlanFromCanvas({
        nodes: [
          ...sourceNodes,
          { id, type: "imageTransition", data: { scene: data.scene } },
        ],
        edges: flow.getEdges(),
        nodeId: id,
        config,
        runs,
        completions,
      }),
    [sourceNodes, wires, id, data.scene, flow, config, runs, completions]
  );
  const plan = model.plan;
  const loaded = useImageTransitionSources(
    plan.kind === "ready" ? plan.images : [],
    media.get
  );
  const out = useNodeConnections({
    handleType: "source",
    handleId: config.outHandle,
  });
  const first = useNodeConnections({
    handleType: "source",
    handleId: config.startFrameHandle,
  });
  const last = useNodeConnections({
    handleType: "source",
    handleId: config.endFrameHandle,
  });
  const [progress, setProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [failure, setFailure] = useState<{
    key: string;
    message: string;
  } | null>(null);
  const inflight = useRef<Inflight | null>(null);
  const key = plan.kind === "ready" ? plan.key : null;
  const livePlan = useCallback(
    (nodes = flow.getNodes()) =>
      imageTransitionPlanFromCanvas({
        nodes: nodes.map((node) =>
          node.id === id && doc.live
            ? {
                ...node,
                data: { ...node.data, scene: doc.dataValue(id, "scene") },
              }
            : node
        ),
        edges: flow.getEdges(),
        nodeId: id,
        config,
        runs: $flowRuns.get(),
        completions: $flowLlmCompletions.get(),
      }),
    [flow, id, config, doc]
  );
  const renderTransition = useCallback(
    async function render(
      observeWrites: ObserveRenderWrites,
      wanted: Wanted
    ): Promise<NodeRunOutcome> {
      if (!isOwner()) {
        return { ok: false, error: "This tab is read-only" };
      }
      const fresh = livePlan();
      if (fresh.plan.kind !== "ready") {
        return { ok: false, error: fresh.plan.message };
      }
      const target = fresh.plan;
      const needs = {
        frames:
          wanted.frames &&
          (!fresh.stored.frames || fresh.stored.framesKey !== target.key),
        video:
          wanted.video &&
          (!fresh.stored.media || fresh.stored.renderKey !== target.key),
      };
      if (!(needs.frames || needs.video)) {
        return { ok: true };
      }
      const previous = inflight.current;
      if (previous?.key === target.key) {
        const outcome = await previous.promise;
        if (!outcome.ok) {
          return outcome;
        }
        return render(observeWrites, wanted);
      }
      previous?.controller.abort();
      const controller = new AbortController();
      setProgress({ done: 0, total: 1 });
      setFailure(null);
      const snapshot = structuredClone(target);
      let shownAt = 0;
      const promise = (async (): Promise<NodeRunOutcome> => {
        try {
          const result = await renderImageTransition({
            plan: snapshot,
            media: observeWrites(controller.signal, () => {
              const current = livePlan().plan;
              return (
                isOwner() &&
                current.kind === "ready" &&
                current.key === snapshot.key
              );
            }),
            config,
            signal: controller.signal,
            wanted: needs,
            onProgress: (done, total) => {
              const at = Date.now();
              if (
                inflight.current?.controller === controller &&
                (done === total || at - shownAt >= RENDER_PROGRESS_INTERVAL_MS)
              ) {
                shownAt = at;
                setProgress({ done, total });
              }
            },
          });
          controller.signal.throwIfAborted();
          if (!isOwner() || livePlan().plan.kind !== "ready") {
            return {
              ok: false,
              error: "The sequence changed during rendering",
            };
          }
          let committed = false;
          flushSync(() =>
            flow.setNodes((nodes) => {
              const current = livePlan(nodes);
              if (
                !isOwner() ||
                controller.signal.aborted ||
                current.plan.kind !== "ready" ||
                current.plan.key !== snapshot.key
              ) {
                return nodes;
              }
              committed = true;
              return nodes.map((node) =>
                node.id === id
                  ? {
                      ...node,
                      data: {
                        ...node.data,
                        ...(result.media
                          ? { media: result.media, renderKey: snapshot.key }
                          : {}),
                        ...(result.frames
                          ? { frames: result.frames, framesKey: snapshot.key }
                          : {}),
                      },
                    }
                  : node
              );
            })
          );
          return committed
            ? { ok: true }
            : { ok: false, error: "The sequence changed during rendering" };
        } catch (reason) {
          const message = controller.signal.aborted
            ? "Render stopped"
            : reason instanceof Error
              ? reason.message
              : "The sequence could not be rendered.";
          if (
            inflight.current?.controller === controller &&
            !controller.signal.aborted
          ) {
            setFailure({ key: snapshot.key, message });
          }
          return { ok: false, error: message };
        } finally {
          if (inflight.current?.controller === controller) {
            inflight.current = null;
            if (mounted.current) {
              setProgress(null);
            }
          }
        }
      })();
      inflight.current = { key: target.key, controller, promise };
      return promise;
    },
    [isOwner, livePlan, config, flow, id]
  );
  useEffect(() => {
    if (inflight.current && inflight.current.key !== key) {
      inflight.current.controller.abort();
    }
  }, [key]);
  useEffect(() => {
    if (!isOwner()) {
      inflight.current?.controller.abort();
    }
  }, [writer, isOwner]);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      inflight.current?.controller.abort();
    };
  }, []);
  const run = useTransientCanvasRun(
    "Image Transition rendering",
    media,
    renderTransition
  );

  const handleRun = useCallback(() => {
    const outputs = flow.getEdges().filter((edge) => edge.source === id);
    const frames = outputs.some(
      (edge) =>
        edge.sourceHandle === config.startFrameHandle ||
        edge.sourceHandle === config.endFrameHandle
    );
    const video = outputs.some(
      (edge) => edge.sourceHandle === config.outHandle
    );
    return run({ frames: frames || !video, video: video || !frames });
  }, [flow, id, config, run]);
  useRegisterNodeRunner(id, handleRun);
  const current =
    key !== null && stored.media !== null && stored.renderKey === key;
  const framesCurrent =
    key !== null && stored.frames !== null && stored.framesKey === key;
  const failed = failure?.key === key ? failure.message : null;
  const state: NodeState = progress
    ? "running"
    : plan.kind === "blocked" || failed || loaded.error
      ? "error"
      : plan.kind === "empty"
        ? "idle"
        : current && framesCurrent
          ? "complete"
          : "ready";
  usePublishNodeState(id, state);
  const change = useCallback(
    (next: ImageTransitionScene, gesture?: ImageTransitionEdit) => {
      if (!isOwner()) {
        return;
      }
      const fresh = livePlan();
      if (fresh.plan.kind !== "ready") {
        return;
      }
      const nextScene = reconcileImageTransitionScene(
        next,
        fresh.plan.images.map((image) => image.id)
      );
      const reordered =
        nextScene.order.join("\n") !== fresh.plan.scene.order.join("\n");
      history.record(
        "Edit image sequence",
        () => {
          update({ scene: nextScene });
          if (reordered) {
            flow.setEdges((edges) =>
              orderImageTransitionEdges(
                edges,
                id,
                config.inHandle,
                nextScene.order
              )
            );
          }
        },
        {
          scope: { ...fieldScope(id, ["scene"]), order: reordered },
          ...(gesture ? { coalesceKey: `${id}:${gesture.id}` } : {}),
        }
      );
      if (gesture?.final) {
        history.breakCoalescing();
      }
    },
    [isOwner, livePlan, history, update, flow, id, config.inHandle]
  );
  const detach = (edgeId: string) => {
    if (isOwner()) {
      history.record(
        "Disconnect sequence image",
        () =>
          flow.setEdges((edges) => edges.filter((edge) => edge.id !== edgeId)),
        { scope: STRUCTURE_SCOPE }
      );
    }
  };
  const value =
    plan.kind === "ready"
      ? plan.scene
      : (stored.scene ?? createImageTransitionScene([]));
  const rows = model.inputs.map((input, index) => ({
    edgeId: input.edgeId,
    index: index + 1,
    label: input.label,
    datatype: "image",
    thumbnail: loaded.sources.find((source) => source.id === input.edgeId)?.src,
  }));
  const description = progress
    ? `Rendering ${Math.round((progress.done / progress.total) * 100)}%`
    : current && stored.media
      ? `${stored.media.width} × ${stored.media.height} · ${(stored.media.durationMs / 1000).toFixed(1)} s`
      : stored.media
        ? "Render to update · previous output retained"
        : "Render to create an MP4";
  const problem =
    plan.kind !== "ready" ? plan.message : (loaded.error ?? failed);
  return (
    <ImageTransitionCard
      canRender={
        writer === "owner" &&
        plan.kind === "ready" &&
        !loaded.loading &&
        !loaded.error &&
        !(current && framesCurrent)
      }
      description={description}
      endHandle={config.endFrameHandle}
      headerActions={<NodeCloseButton />}
      history={{
        onKey: undo.handleKey,
        undo: undo.undo,
        redo: undo.redo,
        canUndo: undo.canUndo,
        canRedo: undo.canRedo,
      }}
      inputHandle={config.inHandle}
      lifted={dragging}
      naming={naming}
      onChange={change}
      onDetach={detach}
      onDownload={
        stored.media
          ? async () => {
              const ref = readImageTransitionData(
                flow.getNode(id)?.data ?? {}
              ).media;
              if (ref) {
                const blob = await media.get(ref.assetId);
                if (blob) {
                  downloadBlob(blob, ref.name);
                }
              }
            }
          : undefined
      }
      onRemoveSource={detach}
      onRender={() => {
        run({ frames: true, video: true });
      }}
      onReorder={(from, to) => {
        const order = [...value.order];
        const item = order.splice(from - 1, 1)[0];
        if (item) {
          order.splice(to - 1, 0, item);
          change({ ...value, order });
        }
      }}
      onReset={
        stored.sceneUnreadable
          ? () => {
              if (isOwner()) {
                history.record(
                  "Reset image sequence",
                  () => update({ scene: null }),
                  { scope: fieldScope(id, ["scene"]) }
                );
              }
            }
          : undefined
      }
      onStop={() => inflight.current?.controller.abort()}
      outputs={[
        ...(out.length ? [config.outHandle] : []),
        ...(first.length ? [config.startFrameHandle] : []),
        ...(last.length ? [config.endFrameHandle] : []),
      ]}
      problem={problem}
      readOnly={writer !== "owner"}
      rendering={progress !== null}
      rows={rows}
      sources={loaded.sources}
      startHandle={config.startFrameHandle}
      state={state}
      value={value}
      videoHandle={config.outHandle}
    />
  );
}
