import {
  DEPTH_LIGHT_DEFAULT_VIDEO,
  type DepthConvention,
  DepthLightCard,
  type DepthLighting,
  exportDepthLightFrames,
  exportDepthLightVideo,
} from "@splayflo/uikit";
import {
  useNodeConnections,
  useNodesData,
  useReactFlow,
  useStore,
} from "@xyflow/react";
import * as React from "react";
import { flushSync } from "react-dom";
import { useCanvasHistory } from "@/canvasHistory/CanvasHistoryContext";
import { fieldScope, STRUCTURE_SCOPE } from "@/canvasHistory/scopePresets";
import { NodeCloseButton } from "@/editor/components/NodeCloseButton/NodeCloseButton";
import { useCanvasWriterStatus } from "@/editor/FlowPersistenceContext";
import {
  type ObserveRenderWrites,
  useTransientCanvasRun,
} from "@/editor/useTransientCanvasRun";
import { useAssetUrl } from "@/nodes/image/useAssetUrl/useAssetUrl";
import { mergeWires } from "@/nodes/merge/mergeWires";
import { mergeWiresEqual } from "@/nodes/merge/mergeWiresEqual";
import { RENDER_PROGRESS_INTERVAL_MS } from "@/nodes/parallaxScene/constants";
import { describeSceneFrames } from "@/nodes/parallaxScene/describeSceneFrames";
import { describeSceneVideo } from "@/nodes/parallaxScene/describeSceneVideo";
import { resolveSceneDepth } from "@/nodes/parallaxScene/resolveSceneDepth";
import type { SceneFrames, VideoMediaRef } from "@/nodes/parallaxScene/types";
import { useFlowStorage } from "@/storage/FlowStorageContext";
import { $flowLlmCompletions } from "@/stores/flowLlmCompletions";
import type { NodeRunOutcome } from "@/stores/flowNodeRunners";
import {
  $playingScene,
  pauseScene,
  playScene,
} from "@/stores/flowPlayingScene";
import { $flowRuns } from "@/stores/flowRuns";
import { downloadBlob } from "@/utils/downloadBlob/downloadBlob";
import { isRecord } from "@/utils/isRecord";
import { pickRecordKeys } from "@/utils/pickRecordKeys";
import { shallowEqualRecords } from "@/utils/shallowEqualRecords";
import { useNodeName } from "@/utils/useNodeName/useNodeName";
import { usePublishNodeState } from "@/utils/usePublishNodeState/usePublishNodeState";
import { useRegisterNodeRunner } from "@/utils/useRegisterNodeRunner/useRegisterNodeRunner";
import { useStoreSlice } from "@/utils/useStoreSlice/useStoreSlice";
import { mergeNodeDataPatch } from "@/utils/useUpdateNodeData/mergeNodeDataPatch";
import { useUpdateNodeData } from "@/utils/useUpdateNodeData/useUpdateNodeData";
import { DEPTH_LIGHT_TEXT } from "./constants";
import { getDepthLightNodeState } from "./getDepthLightNodeState";
import { planDepthLightRender } from "./planDepthLightRender";
import { depthLightPlanFromCanvas } from "./planFromCanvas";
import { readDepthLightData } from "./readDepthLightData";
import {
  type DepthLightRenderInput,
  type RenderDepthLightFramesOutcome,
  type RenderDepthLightVideoOutcome,
  renderDepthLightFrames,
  renderDepthLightVideo,
} from "./renderDepthLight";
import { swapDepthLightEdges } from "./swapDepthLightEdges";
import type { DepthLightNodeConfig } from "./types";

type RenderTarget = {
  renderKey: string;
  framesKey: string;
  input: DepthLightRenderInput;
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

function useIsWired(handleId: string): boolean {
  return useNodeConnections({ handleType: "source", handleId }).length > 0;
}

/** Render a lit scene on request from the card or a connected node. */
export function DepthLightNode({
  id,
  data,
  dragging,
  config,
}: {
  id: string;
  data: Record<string, unknown>;
  dragging?: boolean;
  config: DepthLightNodeConfig;
}) {
  const reactFlow = useReactFlow();
  const updateData = useUpdateNodeData(id, mergeNodeDataPatch);
  const history = useCanvasHistory();
  const writerStatus = useCanvasWriterStatus();
  const { media } = useFlowStorage();
  const naming = useNodeName(id, "depthLight", data).titleProps;

  const pictureWire = useStore(
    (store) =>
      mergeWires(store.edges, id, config.pictureHandle, (nodeId) =>
        store.nodeLookup.has(nodeId)
      )[0] ?? null,
    (a, b) => mergeWiresEqual(a ? [a] : [], b ? [b] : [])
  );
  const depthWire = useStore(
    (store) =>
      mergeWires(store.edges, id, config.depthHandle, (nodeId) =>
        store.nodeLookup.has(nodeId)
      )[0] ?? null,
    (a, b) => mergeWiresEqual(a ? [a] : [], b ? [b] : [])
  );
  const sourceIds = React.useMemo(
    () => [
      ...new Set([
        ...(pictureWire ? [pictureWire.source] : []),
        ...(depthWire ? [depthWire.source] : []),
      ]),
    ],
    [pictureWire, depthWire]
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
  const outWired = useIsWired(config.outHandle);
  const startFrameWired = useIsWired(config.startFrameHandle);
  const endFrameWired = useIsWired(config.endFrameHandle);
  const playing = useStoreSlice($playingScene, (current) => current === id);

  const stored = React.useMemo(() => readDepthLightData(data), [data]);
  const shared = {
    sources,
    runs,
    completions,
    resolveSourcePayload: config.resolveSourcePayload,
    resolveDatatype: config.resolveDatatype,
    handleDatatypes: config.handleDatatypes,
  };
  const picture = resolveSceneDepth({ ...shared, wire: pictureWire });
  const depth = resolveSceneDepth({ ...shared, wire: depthWire });
  const plan = planDepthLightRender({
    picture,
    depth,
    convention: stored.depthConvention,
    lighting: stored.lighting,
  });
  const pictureUrl = useAssetUrl(picture?.image?.assetId);
  const depthUrl = useAssetUrl(depth?.image?.assetId);
  // Why the pair cannot be drawn on this device: the card's words, or a file
  // the asset store no longer holds. The state, Render and the runner all go
  // by it, so a cascade is refused with what the stage says.
  const imageMissing =
    plan.kind === "ready" &&
    !(pictureUrl.blobPending || depthUrl.blobPending) &&
    !(pictureUrl.hasBlob && depthUrl.hasBlob);
  const exportVideo = config.exportVideo ?? exportDepthLightVideo;
  const exportFrames = config.exportFrames ?? exportDepthLightFrames;

  const [cardError, setPairError] = React.useState<string | null>(null);
  const pairError =
    cardError ?? (imageMissing ? DEPTH_LIGHT_TEXT.imageMissing : null);
  const pairErrorRef = React.useRef(pairError);
  React.useLayoutEffect(() => {
    pairErrorRef.current = pairError;
  });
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

  // One render per key at a time. A newer key aborts the older render, so a
  // result made for a picture that is gone is never stored under the new key;
  // the runner, Render and Download MP4 share an in-flight render for one key.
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
      const promise = renderDepthLightVideo({
        input: target.input,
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
      }).then((outcome: RenderDepthLightVideoOutcome): RenderResult => {
        const own =
          inflight.current?.controller === controller ? inflight.current : null;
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
    [exportVideo, updateData]
  );

  // The Start and End frames: two draws and two PNGs, rendered apart from the
  // video so a cascade that wants only the frames never waits for an encode.
  const startFramesRender = React.useCallback(
    (
      observeWrites: ObserveRenderWrites,
      target: RenderTarget
    ): Promise<FramesResult> => {
      const current = framesInflight.current;
      if (current !== null && current.key === target.framesKey) {
        return current.promise;
      }
      current?.controller.abort();
      const controller = new AbortController();
      setFramesRendering(true);
      const promise = renderDepthLightFrames({
        input: target.input,
        media: observeWrites(controller.signal),
        exportFrames,
        signal: controller.signal,
        now: Date.now,
      }).then((outcome: RenderDepthLightFramesOutcome): FramesResult => {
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
          setFailure({ key: target.framesKey, error: outcome.error });
          return { ok: false, error: outcome.error };
        }
        setFailure(null);
        flushSync(() =>
          updateData({ frames: outcome.frames, framesKey: target.framesKey })
        );
        return { ok: true, frames: outcome.frames };
      });
      framesInflight.current = {
        key: target.framesKey,
        controller,
        promise,
        stopped: false,
      };
      return promise;
    },
    [exportFrames, updateData]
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
      if (pairErrorRef.current !== null) {
        return { ok: false, error: pairErrorRef.current };
      }
      const fresh = depthLightPlanFromCanvas({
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
      const freshTarget: RenderTarget = {
        renderKey: fresh.plan.renderKey,
        framesKey: fresh.plan.framesKey,
        input: {
          picture: fresh.plan.picture,
          depth: fresh.plan.depth,
          convention: fresh.stored.depthConvention,
          lighting: fresh.stored.lighting,
        },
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
        fresh.stored.framesKey === fresh.plan.framesKey;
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
    "Depth Light rendering",
    media,
    runFromCanvas
  );
  const renderStale = useTransientCanvasRun(
    "Depth Light rendering",
    media,
    renderStaleWork
  );
  const renderForDownload = useTransientCanvasRun(
    "Depth Light rendering",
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
    stored.framesKey === plan.framesKey;
  const nodeState = getDepthLightNodeState({
    plan,
    storedKey: stored.renderKey,
    hasMedia: stored.media !== null,
    storedFramesKey: stored.framesKey,
    hasFrames: stored.frames !== null,
    rendering: rendering !== null || framesRendering,
    failure,
    loadError: pairError,
  });
  usePublishNodeState(id, nodeState.state);

  const owner = writerStatus === "owner";
  const target: RenderTarget | null =
    plan.kind === "ready"
      ? {
          renderKey: plan.renderKey,
          framesKey: plan.framesKey,
          input: {
            picture: plan.picture,
            depth: plan.depth,
            convention: stored.depthConvention,
            lighting: stored.lighting,
          },
        }
      : null;
  const canRender =
    owner &&
    target !== null &&
    pairError === null &&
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

  const onLightingChange = React.useCallback(
    (next: DepthLighting, options: { gesture?: string }) =>
      history.record("Edit light", () => updateData({ lighting: next }), {
        scope: fieldScope(id, ["lighting"]),
        ...(options.gesture ? { coalesceKey: `${id}:${options.gesture}` } : {}),
      }),
    [history, id, updateData]
  );
  const onLightingReset = React.useCallback(
    () =>
      history.record("Reset light", () => updateData({ lighting: null }), {
        scope: fieldScope(id, ["lighting"]),
      }),
    [history, id, updateData]
  );
  const onGestureEnd = React.useCallback(
    () => history.breakCoalescing(),
    [history]
  );
  const onPlayingChange = React.useCallback(
    (next: boolean) => (next ? playScene(id) : pauseScene(id)),
    [id]
  );
  const setConvention = React.useCallback(
    (convention: DepthConvention) =>
      history.record(
        "Depth map encoding",
        () => updateData({ depthConvention: convention }),
        { scope: fieldScope(id, ["depthConvention"]) }
      ),
    [history, id, updateData]
  );
  const swap = React.useCallback(
    () =>
      history.record(
        "Swap picture and depth map",
        () =>
          reactFlow.setEdges((edges) =>
            swapDepthLightEdges(edges, id, {
              pictureHandle: config.pictureHandle,
              depthHandle: config.depthHandle,
            })
          ),
        { scope: STRUCTURE_SCOPE }
      ),
    [config.depthHandle, config.pictureHandle, history, id, reactFlow]
  );

  // Why the stage cannot draw: the plan's words, then the files.
  let inputMessage: {
    text: string;
    tone: "idle" | "busy" | "warning" | "danger";
  } | null = null;
  if (plan.kind === "blocked") {
    inputMessage = {
      text: plan.error,
      tone: plan.error.startsWith("Shapes") ? "warning" : "danger",
    };
  } else if (plan.kind === "waiting") {
    inputMessage = { text: plan.message, tone: "busy" };
  } else if (plan.kind === "ready") {
    if (pictureUrl.blobPending || depthUrl.blobPending) {
      inputMessage = { text: "Loading images…", tone: "busy" };
    } else if (!(pictureUrl.hasBlob && depthUrl.hasBlob)) {
      inputMessage = {
        text: "Image missing from this browser",
        tone: "danger",
      };
    }
  }
  const rendersNow = rendering !== null || framesRendering;
  const fps = stored.lighting?.video.fps ?? DEPTH_LIGHT_DEFAULT_VIDEO.fps;

  return (
    <DepthLightCard
      depth={{
        handleId: config.depthHandle,
        wired: depthWire !== null,
        name: depth?.label ?? null,
        src: depthUrl.src ?? null,
        size: depth?.image
          ? { width: depth.image.width, height: depth.image.height }
          : null,
        convention: stored.depthConvention,
        onConventionChange: setConvention,
      }}
      download={{
        mp4Enabled: owner && (current || canRender),
        onMp4: () => {
          downloadMp4();
        },
        onFile: (file) => downloadBlob(file.blob, file.name),
      }}
      failure={
        failure &&
        plan.kind === "ready" &&
        (failure.key === plan.renderKey || failure.key === plan.framesKey)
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
      headerActions={<NodeCloseButton />}
      inputMessage={inputMessage}
      lifted={dragging}
      lighting={stored.lighting}
      lightingUnreadable={stored.lightingUnreadable}
      naming={naming}
      nodeState={nodeState.state}
      onGestureEnd={onGestureEnd}
      onLightingChange={onLightingChange}
      onLightingReset={onLightingReset}
      onPairError={setPairError}
      onPlayingChange={onPlayingChange}
      onSizeChange={() => updateData({ cardFit: "manual" })}
      onSwap={swap}
      output={{
        handleId: config.outHandle,
        wired: outWired,
        description: describeSceneVideo({
          media: stored.media,
          progress: rendering,
          current,
          fps,
        }),
      }}
      picture={{
        handleId: config.pictureHandle,
        wired: pictureWire !== null,
        name: picture?.label ?? null,
        src: pictureUrl.src ?? null,
        size: picture?.image
          ? { width: picture.image.width, height: picture.image.height }
          : null,
      }}
      playing={playing}
      problem={
        plan.kind === "blocked" || plan.kind === "waiting"
          ? null
          : nodeState.problem
      }
      readOnly={!owner}
      render={{
        canRender,
        rendering: rendersNow,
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
      resizable
      sized={data.cardFit === "manual"}
    />
  );
}
