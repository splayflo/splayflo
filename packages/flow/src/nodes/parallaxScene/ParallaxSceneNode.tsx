import {
  cameraNeedsDepth,
  cameraNeedsDepthText,
  type DepthConvention,
  exportScene,
  exportSceneFrames,
  type LoadedScene,
  type ParallaxExportFile,
  ParallaxSceneCard,
  type SceneEdit,
  type SceneEditOptions,
  type SceneMove,
  type SceneView,
  sceneFrame,
} from "@splayflo/uikit";
import {
  useNodeConnections,
  useNodesData,
  useReactFlow,
  useStore,
} from "@xyflow/react";
import * as React from "react";
import { flushSync } from "react-dom";
import { useCanvasDoc } from "@/canvasDoc/useCanvasDoc";
import { useCanvasHistory } from "@/canvasHistory/CanvasHistoryContext";
import { fieldScope, STRUCTURE_SCOPE } from "@/canvasHistory/scopePresets";
import type { StepScope } from "@/canvasHistory/types";
import { useObjectHistoryBinding } from "@/canvasHistory/useObjectHistoryBinding";
import { NodeCloseButton } from "@/editor/components/NodeCloseButton/NodeCloseButton";
import { useCanvasWriterStatus } from "@/editor/FlowPersistenceContext";
import {
  type ObserveRenderWrites,
  useTransientCanvasRun,
} from "@/editor/useTransientCanvasRun";
import { mergeWires } from "@/nodes/merge/mergeWires";
import { mergeWiresEqual } from "@/nodes/merge/mergeWiresEqual";
import { useFlowStorage } from "@/storage/FlowStorageContext";
import { $flowLlmCompletions } from "@/stores/flowLlmCompletions";
import type { NodeRunOutcome } from "@/stores/flowNodeRunners";
import {
  $playingScene,
  claimAutoPlay,
  pauseScene,
  playScene,
} from "@/stores/flowPlayingScene";
import { $flowRuns } from "@/stores/flowRuns";
import { downloadBlob } from "@/utils/downloadBlob/downloadBlob";
import { isRecord } from "@/utils/isRecord";
import { moveFaninEdge } from "@/utils/moveFaninEdge/moveFaninEdge";
import { pickRecordKeys } from "@/utils/pickRecordKeys";
import { shallowEqualRecords } from "@/utils/shallowEqualRecords";
import { useNodeName } from "@/utils/useNodeName/useNodeName";
import { usePublishNodeState } from "@/utils/usePublishNodeState/usePublishNodeState";
import { useRegisterNodeRunner } from "@/utils/useRegisterNodeRunner/useRegisterNodeRunner";
import { useStoreSlice } from "@/utils/useStoreSlice/useStoreSlice";
import { mergeNodeDataPatch } from "@/utils/useUpdateNodeData/mergeNodeDataPatch";
import { useUpdateNodeData } from "@/utils/useUpdateNodeData/useUpdateNodeData";
import { cameraBlockText } from "./cameraBlockText";
import {
  PARALLAX_SCENE_OBJECT,
  RENDER_PROGRESS_INTERVAL_MS,
} from "./constants";
import { createSceneCache } from "./createSceneCache";
import { describeSceneFrames } from "./describeSceneFrames";
import { describeSceneVideo } from "./describeSceneVideo";
import { getParallaxSceneNodeState } from "./getParallaxSceneNodeState";
import { planFromCanvas } from "./planFromCanvas";
import { planSceneRender } from "./planSceneRender";
import { readSceneData } from "./readSceneData";
import { type RenderSceneOutcome, renderScene } from "./renderScene";
import {
  type RenderSceneFramesOutcome,
  renderSceneFrames,
} from "./renderSceneFrames";
import { resolveSceneDepth } from "./resolveSceneDepth";
import { resolveSceneInputs } from "./resolveSceneInputs";
import { sceneLoadRequest } from "./sceneLoadRequest";
import { sceneSettings } from "./sceneSettings";
import { sceneWires } from "./sceneWires";
import { sceneWiresEqual } from "./sceneWiresEqual";
import type {
  ParallaxSceneNodeConfig,
  SceneFrames,
  SceneLoadRequest,
  VideoMediaRef,
} from "./types";
import { useSceneLoad } from "./useSceneLoad";
import { wireRoster } from "./wireRoster";
import { type SceneWireSetting, writeSceneWire } from "./writeSceneWire";

type RenderTarget = {
  renderKey: string;
  request: SceneLoadRequest;
  settings: ReturnType<typeof sceneSettings>;
  move: SceneMove;
};
type RenderResult =
  | { ok: true; media: VideoMediaRef }
  | { ok: false; error: string };
type FramesResult =
  | { ok: true; frames: SceneFrames }
  | { ok: false; error: string };
type Inflight<T> = {
  key: string;
  controller: AbortController;
  promise: Promise<T>;
  /** Stop aborted it, not a newer key. */
  stopped: boolean;
};

export function ParallaxSceneNode({
  id,
  data,
  dragging,
  config,
}: {
  id: string;
  data: Record<string, unknown>;
  dragging?: boolean;
  config: ParallaxSceneNodeConfig;
}) {
  const reactFlow = useReactFlow();
  const updateData = useUpdateNodeData(id, mergeNodeDataPatch);
  const history = useCanvasHistory();
  const writerStatus = useCanvasWriterStatus();
  const { media } = useFlowStorage();
  const naming = useNodeName(id, "parallaxScene", data).titleProps;
  const canvasDoc = useCanvasDoc();
  const sceneHistory = React.useMemo(
    () => canvasDoc.objectHistory(`${id}:${PARALLAX_SCENE_OBJECT}`),
    [canvasDoc, id]
  );
  const sceneUndo = useObjectHistoryBinding(sceneHistory);

  // Ranked from the edges array, as Merge Video does; each socket says what its wires are.
  const layerWires = useStore(
    (store) =>
      sceneWires(store.edges, id, config.layersHandle, "layer", (nodeId) =>
        store.nodeLookup.has(nodeId)
      ),
    sceneWiresEqual
  );
  const objectWires = useStore(
    (store) =>
      sceneWires(store.edges, id, config.objectsHandle, "object", (nodeId) =>
        store.nodeLookup.has(nodeId)
      ),
    sceneWiresEqual
  );
  const depthWires = useStore(
    (store) =>
      mergeWires(store.edges, id, config.depthHandle, (nodeId) =>
        store.nodeLookup.has(nodeId)
      ),
    mergeWiresEqual
  );
  const depthWire = depthWires[0] ?? null;
  const sourceIds = React.useMemo(
    () => [
      ...new Set([
        ...layerWires.map((wire) => wire.source),
        ...objectWires.map((wire) => wire.source),
        ...(depthWire ? [depthWire.source] : []),
      ]),
    ],
    [layerWires, objectWires, depthWire]
  );
  const sourceNodes = useNodesData(sourceIds);
  const sources = React.useMemo(
    () =>
      sourceNodes.flatMap((node) =>
        isRecord(node.data)
          ? [{ id: node.id, type: node.type, data: node.data }]
          : []
      ),
    [sourceNodes]
  );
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
  const outWired =
    useNodeConnections({ handleType: "source", handleId: config.outHandle })
      .length > 0;
  const startFrameWired =
    useNodeConnections({
      handleType: "source",
      handleId: config.startFrameHandle,
    }).length > 0;
  const endFrameWired =
    useNodeConnections({
      handleType: "source",
      handleId: config.endFrameHandle,
    }).length > 0;
  const playing = useStoreSlice($playingScene, (current) => current === id);

  // Read once per data change: a new `move` every render would rebuild the
  // card's frame, redraw it and rerun its empty-area check on every Play.
  const stored = React.useMemo(() => readSceneData(data), [data]);
  const shared = {
    sources,
    runs,
    completions,
    resolveSourcePayload: config.resolveSourcePayload,
    resolveDatatype: config.resolveDatatype,
    handleDatatypes: config.handleDatatypes,
  };
  const layers = resolveSceneInputs({ ...shared, wires: layerWires });
  const objects = resolveSceneInputs({ ...shared, wires: objectWires });
  const depth = resolveSceneDepth({ ...shared, wire: depthWire });
  const plan = planSceneRender({
    layers,
    objects,
    depth,
    move: stored.move,
    convention: stored.depthConvention,
  });
  const settings = React.useMemo(
    () => sceneSettings(layerWires, objectWires),
    [layerWires, objectWires]
  );

  const cache = React.useMemo(
    () => createSceneCache(media.get, config.sceneDeps),
    [media, config.sceneDeps]
  );
  const request =
    plan.kind === "ready"
      ? sceneLoadRequest(plan, stored.depthConvention)
      : null;
  const loaded = useSceneLoad(cache, request);
  const exportVideo = config.exportVideo ?? exportScene;
  const exportFrames = config.exportFrames ?? exportSceneFrames;

  const [rendering, setRendering] = React.useState<{
    done: number;
    total: number;
  } | null>(null);
  const [failure, setFailure] = React.useState<{
    key: string;
    error: string;
  } | null>(null);
  const inflight = React.useRef<Inflight<RenderResult> | null>(null);
  const [framesRendering, setFramesRendering] = React.useState(false);
  const framesInflight = React.useRef<Inflight<FramesResult> | null>(null);

  // One render per key at a time. A newer key aborts the older render; the
  // runner, Render and Download MP4 share an in-flight render for one key.
  const startRender = React.useCallback(
    (
      observeWrites: ObserveRenderWrites,
      target: RenderTarget
    ): Promise<RenderResult> => {
      const current = inflight.current;
      if (current !== null && current.key === target.renderKey) {
        return current.promise;
      }
      current?.controller.abort();
      const controller = new AbortController();
      setRendering({ done: 0, total: 1 });
      // A frame takes milliseconds; showing each one re-rendered the node and
      // its card hundreds of times. The last frame always shows.
      let shownAt = Date.now();
      const work = async (): Promise<RenderSceneOutcome> => {
        const scene: LoadedScene = await cache.load(target.request);
        if (controller.signal.aborted) {
          return { kind: "aborted" };
        }
        const frame = sceneFrame(scene, target.settings, target.move);
        // Before encoding: a video drawn without depth is never made.
        if (cameraNeedsDepth(frame)) {
          return {
            kind: "failed",
            error: cameraNeedsDepthText(scene.depthIssue),
          };
        }
        return renderScene({
          frame,
          move: target.move,
          media: observeWrites(controller.signal),
          exportVideo,
          signal: controller.signal,
          now: Date.now,
          onProgress: (done, total) => {
            if (inflight.current?.controller !== controller) {
              return;
            }
            const at = Date.now();
            if (done === total || at - shownAt >= RENDER_PROGRESS_INTERVAL_MS) {
              shownAt = at;
              setRendering({ done, total });
            }
          },
        });
      };
      const promise = work()
        .catch(
          (error: unknown): RenderSceneOutcome =>
            controller.signal.aborted
              ? { kind: "aborted" }
              : {
                  kind: "failed",
                  error:
                    error instanceof Error
                      ? error.message
                      : "The scene could not be loaded",
                }
        )
        .then((outcome): RenderResult => {
          const own =
            inflight.current?.controller === controller
              ? inflight.current
              : null;
          if (own) {
            inflight.current = null;
            setRendering(null);
          }
          if (outcome.kind === "aborted") {
            return {
              ok: false,
              error: own?.stopped
                ? "Render stopped"
                : "A newer render replaced this one",
            };
          }
          if (outcome.kind === "failed") {
            setFailure({ key: target.renderKey, error: outcome.error });
            return { ok: false, error: outcome.error };
          }
          setFailure(null);
          // A system write: outside any history step, like Merge Video's
          // render. Flushed: a cascade calls the next runner as soon as this
          // one resolves, and it reads the canvas before React would render.
          flushSync(() =>
            updateData({ media: outcome.media, renderKey: target.renderKey })
          );
          return { ok: true, media: outcome.media };
        });
      inflight.current = {
        key: target.renderKey,
        controller,
        promise,
        stopped: false,
      };
      return promise;
    },
    [cache, exportVideo, updateData]
  );

  // The Start and End frames: two draws and two PNGs, rendered apart from the
  // video so a cascade that wants only the frames never waits for an encode.
  // One render per key at a time, as for the video.
  const startFramesRender = React.useCallback(
    (
      observeWrites: ObserveRenderWrites,
      target: RenderTarget
    ): Promise<FramesResult> => {
      const current = framesInflight.current;
      if (current !== null && current.key === target.renderKey) {
        return current.promise;
      }
      current?.controller.abort();
      const controller = new AbortController();
      setFramesRendering(true);
      const work = async (): Promise<RenderSceneFramesOutcome> => {
        const scene: LoadedScene = await cache.load(target.request);
        if (controller.signal.aborted) {
          return { kind: "aborted" };
        }
        const frame = sceneFrame(scene, target.settings, target.move);
        if (cameraNeedsDepth(frame)) {
          return {
            kind: "failed",
            error: cameraNeedsDepthText(scene.depthIssue),
          };
        }
        return renderSceneFrames({
          frame,
          move: target.move,
          media: observeWrites(controller.signal),
          exportFrames,
          signal: controller.signal,
          now: Date.now,
        });
      };
      const promise = work()
        .catch(
          (error: unknown): RenderSceneFramesOutcome =>
            controller.signal.aborted
              ? { kind: "aborted" }
              : {
                  kind: "failed",
                  error:
                    error instanceof Error
                      ? error.message
                      : "The scene could not be loaded",
                }
        )
        .then((outcome): FramesResult => {
          const own =
            framesInflight.current?.controller === controller
              ? framesInflight.current
              : null;
          if (own) {
            framesInflight.current = null;
            setFramesRendering(false);
          }
          if (outcome.kind === "aborted") {
            return {
              ok: false,
              error: own?.stopped
                ? "Render stopped"
                : "A newer render replaced this one",
            };
          }
          if (outcome.kind === "failed") {
            setFailure({ key: target.renderKey, error: outcome.error });
            return { ok: false, error: outcome.error };
          }
          setFailure(null);
          // A system write, outside any history step, flushed like the video's.
          flushSync(() =>
            updateData({ frames: outcome.frames, framesKey: target.renderKey })
          );
          return { ok: true, frames: outcome.frames };
        });
      framesInflight.current = {
        key: target.renderKey,
        controller,
        promise,
        stopped: false,
      };
      return promise;
    },
    [cache, exportFrames, updateData]
  );

  // Render: whichever is out of date, the frames first (a moment), then the video.
  const renderStaleWork = React.useCallback(
    async (
      observeWrites: ObserveRenderWrites,
      target: RenderTarget,
      stale: { frames: boolean; video: boolean }
    ) => {
      if (
        stale.frames &&
        !(await startFramesRender(observeWrites, target)).ok
      ) {
        return;
      }
      if (stale.video) {
        await startRender(observeWrites, target);
      }
    },
    [startFramesRender, startRender]
  );

  React.useEffect(() => () => inflight.current?.controller.abort(), []);
  React.useEffect(() => () => framesInflight.current?.controller.abort(), []);
  React.useEffect(() => () => pauseScene(id), [id]);

  // The runner re-reads the canvas: in a cascade two runners execute
  // back-to-back with no re-render between them.
  const runFromCanvas = React.useCallback(
    async (observeWrites: ObserveRenderWrites): Promise<NodeRunOutcome> => {
      if (writerStatus !== "owner") {
        return { ok: false, error: "This tab is read-only" };
      }
      const fresh = planFromCanvas({
        nodes: reactFlow.getNodes(),
        edges: reactFlow.getEdges(),
        nodeId: id,
        config,
        runs: $flowRuns.get(),
        completions: $flowLlmCompletions.get(),
      });
      if (fresh.plan.kind === "empty") {
        return { ok: false, error: "Nothing is wired" };
      }
      if (fresh.plan.kind === "blocked") {
        return { ok: false, error: fresh.plan.error };
      }
      if (fresh.plan.kind === "waiting") {
        return { ok: false, error: fresh.plan.message };
      }
      if (fresh.plan.renderBlock !== null) {
        return { ok: false, error: fresh.plan.renderBlock };
      }
      const freshTarget: RenderTarget = {
        renderKey: fresh.plan.renderKey,
        request: sceneLoadRequest(fresh.plan, fresh.stored.depthConvention),
        settings: sceneSettings(fresh.layers, fresh.objects),
        move: fresh.stored.move,
      };
      // Render what the wired outputs need; with none wired, both.
      const outgoing = reactFlow
        .getEdges()
        .filter((edge) => edge.source === id);
      const wiredFrom = (handle: string) =>
        outgoing.some((edge) => edge.sourceHandle === handle);
      const framesWired =
        wiredFrom(config.startFrameHandle) || wiredFrom(config.endFrameHandle);
      const videoWired = wiredFrom(config.outHandle);
      const framesCurrent =
        fresh.stored.frames !== null &&
        fresh.stored.framesKey === fresh.plan.renderKey;
      const videoCurrent =
        fresh.stored.media !== null &&
        fresh.stored.renderKey === fresh.plan.renderKey;
      if ((framesWired || !videoWired) && !framesCurrent) {
        const frames = await startFramesRender(observeWrites, freshTarget);
        if (!frames.ok) {
          return { ok: false, error: frames.error };
        }
      }
      if ((videoWired || !framesWired) && !videoCurrent) {
        const video = await startRender(observeWrites, freshTarget);
        if (!video.ok) {
          return { ok: false, error: video.error };
        }
      }
      return { ok: true };
    },
    [config, id, reactFlow, startFramesRender, startRender, writerStatus]
  );

  const handleRun = useTransientCanvasRun(
    "Parallax Scene rendering",
    media,
    runFromCanvas
  );
  const renderStale = useTransientCanvasRun(
    "Parallax Scene rendering",
    media,
    renderStaleWork
  );
  const renderForDownload = useTransientCanvasRun(
    "Parallax Scene rendering",
    media,
    startRender
  );
  useRegisterNodeRunner(id, handleRun);

  const current =
    plan.kind === "ready" &&
    stored.media !== null &&
    stored.renderKey === plan.renderKey;
  const framesCurrent =
    plan.kind === "ready" &&
    stored.frames !== null &&
    stored.framesKey === plan.renderKey;
  const loadError = loaded.phase === "failed" ? loaded.message : null;
  // A depth map wired but giving no depth is known only once the scene loads.
  const cameraBlock = React.useMemo(
    () =>
      loaded.phase === "ready"
        ? cameraBlockText(
            loaded.scene,
            sceneFrame(loaded.scene, settings, stored.move)
          )
        : null,
    [loaded, settings, stored.move]
  );
  const renderBlock =
    plan.kind === "ready" ? (plan.renderBlock ?? cameraBlock) : null;
  const nodeState = getParallaxSceneNodeState({
    plan,
    storedKey: stored.renderKey,
    hasMedia: stored.media !== null,
    storedFramesKey: stored.framesKey,
    hasFrames: stored.frames !== null,
    rendering: rendering !== null || framesRendering,
    failure,
    loadError,
    cameraBlock,
  });
  usePublishNodeState(id, nodeState.state);

  const owner = writerStatus === "owner";
  const target: RenderTarget | null =
    plan.kind === "ready" && request !== null
      ? { renderKey: plan.renderKey, request, settings, move: stored.move }
      : null;
  const canRender =
    owner &&
    target !== null &&
    loadError === null &&
    renderBlock === null &&
    !(current && framesCurrent);

  const saveVideo = async (video: VideoMediaRef) => {
    const blob = await media.get(video.assetId);
    if (blob) {
      downloadBlob(blob, video.name);
    }
  };
  const downloadMp4 = async () => {
    if (current && stored.media) {
      await saveVideo(stored.media);
      return;
    }
    if (!(canRender && target)) {
      return;
    }
    const result = await renderForDownload(target);
    if (result.ok) {
      await saveVideo(result.media);
    }
  };

  const onEdit = React.useCallback(
    (edit: SceneEdit, options: SceneEditOptions) => {
      const recordOptions = (scope: StepScope) => ({
        scope,
        ...(options.gesture ? { coalesceKey: `${id}:${options.gesture}` } : {}),
      });
      if (edit.kind === "move") {
        history.record(
          "Edit scene",
          () => updateData({ move: edit.move }),
          recordOptions(fieldScope(id, ["move"]))
        );
        return;
      }
      const write = (handle: string, setting: SceneWireSetting) =>
        history.record(
          "Edit scene",
          () =>
            reactFlow.setEdges((edges) =>
              writeSceneWire(edges, {
                nodeId: id,
                sockets: [config.layersHandle, config.objectsHandle],
                edgeId: edit.key,
                handle,
                setting,
              })
            ),
          recordOptions(STRUCTURE_SCOPE)
        );
      if (edit.kind === "layer") {
        write(config.layersHandle, { key: "parallaxLayer", value: edit.layer });
        return;
      }
      write(config.objectsHandle, {
        key: "parallaxObject",
        value: edit.object,
      });
    },
    [
      config.layersHandle,
      config.objectsHandle,
      history,
      id,
      reactFlow,
      updateData,
    ]
  );
  const onGestureEnd = React.useCallback(
    () => history.breakCoalescing(),
    [history]
  );
  const onPlayingChange = React.useCallback(
    (next: boolean) => (next ? playScene(id) : pauseScene(id)),
    [id]
  );
  const onAutoPlay = React.useCallback(() => claimAutoPlay(id), [id]);

  const setConvention = React.useCallback(
    (convention: DepthConvention) =>
      history.record(
        "Depth map colors",
        () => updateData({ depthConvention: convention }),
        {
          scope: fieldScope(id, ["depthConvention"]),
        }
      ),
    [history, id, updateData]
  );
  // Scene wires only: a moving thing's wire order means nothing.
  const reorderSceneWire = React.useCallback(
    (from: number, to: number) => {
      history.record(
        "Reorder input",
        () => {
          reactFlow.setEdges((edges) => [
            ...moveFaninEdge(
              edges,
              id,
              config.layersHandle,
              (nodeId) => reactFlow.getNode(nodeId) !== undefined,
              from,
              to
            ),
          ]);
        },
        { scope: STRUCTURE_SCOPE }
      );
    },
    [config.layersHandle, history, id, reactFlow]
  );
  const detachWire = React.useCallback(
    (edgeId: string) => {
      // Returned, not voided: `deleteElements` runs `onBeforeDelete` first.
      history.record(
        "Detach input",
        () => reactFlow.deleteElements({ edges: [{ id: edgeId }] }),
        {
          scope: STRUCTURE_SCOPE,
        }
      );
    },
    [history, reactFlow]
  );

  let view: SceneView = { phase: "loading" };
  if (plan.kind === "empty") {
    view = { phase: "empty" };
  } else if (plan.kind === "blocked") {
    view = { phase: "problem", message: plan.error };
  } else if (plan.kind === "waiting") {
    view = { phase: "waiting" };
  } else if (loaded.phase === "ready") {
    view = { phase: "ready", scene: loaded.scene };
  } else if (loaded.phase === "failed") {
    view = { phase: "problem", message: loaded.message };
  }

  return (
    <ParallaxSceneCard
      depth={{
        handleId: config.depthHandle,
        wired: depthWire !== null,
        name: depth?.label ?? null,
        convention: stored.depthConvention,
        onConventionChange: setConvention,
      }}
      download={{
        mp4Enabled: owner && (current || canRender),
        onMp4: () => {
          downloadMp4();
        },
        onFile: (file: ParallaxExportFile) =>
          downloadBlob(file.blob, file.name),
      }}
      failure={
        failure && plan.kind === "ready" && failure.key === plan.renderKey
          ? failure.error
          : null
      }
      frames={{
        startHandleId: config.startFrameHandle,
        endHandleId: config.endFrameHandle,
        startWired: startFrameWired,
        endWired: endFrameWired,
        description: describeSceneFrames({
          frames: stored.frames,
          rendering: framesRendering,
          current: framesCurrent,
        }),
      }}
      fullScreen={{ onHistoryKey: sceneUndo.handleKey }}
      headerActions={<NodeCloseButton />}
      lifted={dragging}
      move={stored.move}
      naming={naming}
      nodeState={nodeState.state}
      objects={{
        handleId: config.objectsHandle,
        rows: wireRoster(objects),
        onDetach: detachWire,
        locked: rendering !== null || framesRendering,
      }}
      onAutoPlay={onAutoPlay}
      onEdit={onEdit}
      onGestureEnd={onGestureEnd}
      onPlayingChange={onPlayingChange}
      output={{
        handleId: config.outHandle,
        wired: outWired,
        description: describeSceneVideo({
          media: stored.media,
          progress: rendering,
          current,
          fps: stored.move.fps,
        }),
      }}
      playing={playing}
      problem={nodeState.problem}
      render={{
        canRender,
        rendering: rendering !== null || framesRendering,
        onRender: () => {
          if (target) {
            renderStale(target, { frames: !framesCurrent, video: !current });
          }
        },
        onStop: () => {
          for (const entry of [framesInflight.current, inflight.current]) {
            if (entry) {
              entry.stopped = true;
              entry.controller.abort();
            }
          }
        },
      }}
      scene={{
        handleId: config.layersHandle,
        rows: wireRoster(layers),
        onReorder: reorderSceneWire,
        onDetach: detachWire,
        locked: rendering !== null || framesRendering,
      }}
      settings={settings}
      statusLabel={nodeState.state === "complete" ? "COMPLETE" : ""}
      view={view}
    />
  );
}
