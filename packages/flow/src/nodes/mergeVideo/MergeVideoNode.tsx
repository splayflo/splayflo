import {
  Button,
  ExpandBlock,
  Label,
  Node,
  Switch,
  toast,
} from "@splayflo/uikit";
import {
  useNodeConnections,
  useNodesData,
  useReactFlow,
  useStore,
} from "@xyflow/react";
import { AnimatePresence } from "motion/react";
import * as React from "react";
import { INERT_OBJECT_HISTORY, useCanvasDoc } from "@/canvasDoc/useCanvasDoc";
import { useCanvasHistory } from "@/canvasHistory/CanvasHistoryContext";
import { fieldScope, STRUCTURE_SCOPE } from "@/canvasHistory/scopePresets";
import { useObjectHistoryBinding } from "@/canvasHistory/useObjectHistoryBinding";
import { NodeCloseButton } from "@/editor/components/NodeCloseButton/NodeCloseButton";
import { useSandboxMode } from "@/editor/FlowInteractionContext";
import { useCanvasWriterStatus } from "@/editor/FlowPersistenceContext";
import {
  type ObserveRenderWrites,
  useTransientCanvasRun,
} from "@/editor/useTransientCanvasRun";
import { mergeWires } from "@/nodes/merge/mergeWires";
import { mergeWiresEqual } from "@/nodes/merge/mergeWiresEqual";
import { DATATYPE_SOCKETS } from "@/registry/datatypeSockets.constants";
import { useOptionalCanvasLease } from "@/storage/CanvasLeaseContext";
import { useFlowStorage } from "@/storage/FlowStorageContext";
import { $flowLlmCompletions } from "@/stores/flowLlmCompletions";
import type { NodeRunOutcome } from "@/stores/flowNodeRunners";
import { $flowRuns } from "@/stores/flowRuns";
import { downloadBlob } from "@/utils/downloadBlob/downloadBlob";
import { isRecord } from "@/utils/isRecord";
import { moveFaninEdge } from "@/utils/moveFaninEdge/moveFaninEdge";
import { pickRecordKeys } from "@/utils/pickRecordKeys";
import { shallowEqualRecords } from "@/utils/shallowEqualRecords";
import { socketStateForRow } from "@/utils/socketStateForRow";
import { useNodeName } from "@/utils/useNodeName/useNodeName";
import { usePublishNodeState } from "@/utils/usePublishNodeState/usePublishNodeState";
import { useRegisterNodeRunner } from "@/utils/useRegisterNodeRunner/useRegisterNodeRunner";
import { useStoreSlice } from "@/utils/useStoreSlice/useStoreSlice";
import { mergeNodeDataPatch } from "@/utils/useUpdateNodeData/mergeNodeDataPatch";
import { useUpdateNodeData } from "@/utils/useUpdateNodeData/useUpdateNodeData";
import { describeMergedVideo } from "./describeMergedVideo";
import { getMergeVideoNodeState } from "./getMergeVideoNodeState";
import { planMergeVideoRender } from "./planMergeVideoRender";
import { readEditArrangement } from "./readEditArrangement";
import { readEditSequenceAudio } from "./readEditSequenceAudio";
import { readMergeVideoData } from "./readMergeVideoData";
import { renderMergedVideo } from "./renderMergedVideo";
import { resolveMergeVideoInputs } from "./resolveMergeVideoInputs";
import type {
  MergeVideoNodeConfig,
  MergeVideoPlan,
  VideoEditChange,
  VideoTimelineProps,
} from "./types";

type ReadyPlan = Extract<MergeVideoPlan, { kind: "ready" }>;

type Inflight = {
  key: string;
  controller: AbortController;
  promise: Promise<NodeRunOutcome>;
  /** Stop aborted it, not a newer key. */
  stopped: boolean;
};

export function MergeVideoNode({
  id,
  data,
  dragging,
  config,
}: {
  id: string;
  data: Record<string, unknown>;
  dragging?: boolean;
  config: MergeVideoNodeConfig;
}) {
  const reactFlow = useReactFlow();
  const updateData = useUpdateNodeData(id, mergeNodeDataPatch);
  const history = useCanvasHistory();
  const writerStatus = useCanvasWriterStatus();
  const sandbox = useSandboxMode();
  const lease = useOptionalCanvasLease();
  const writerRef = React.useRef(writerStatus);
  writerRef.current = writerStatus;
  const isOwner = React.useCallback(
    () => (lease ? lease.status.get() : writerRef.current) === "owner",
    [lease]
  );
  const { media } = useFlowStorage();

  // Ranked from the edges array, as Text Merge does: the number on the wire
  // must match the number in the roster and in every error.
  const wires = useStore(
    (store) =>
      mergeWires(store.edges, id, config.inHandle, (nodeId) =>
        store.nodeLookup.has(nodeId)
      ),
    mergeWiresEqual
  );
  const sourceIds = React.useMemo(
    () => [...new Set(wires.map((wire) => wire.source))],
    [wires]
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

  const Timeline = config.Timeline;
  const doc = useCanvasDoc();
  const timelineHistory = React.useMemo(
    () =>
      Timeline ? doc.objectHistory(`${id}:timeline`) : INERT_OBJECT_HISTORY,
    [Timeline, doc, id]
  );
  const undo = useObjectHistoryBinding(timelineHistory);
  const stored = readMergeVideoData(data);
  const inputs = React.useMemo(
    () =>
      resolveMergeVideoInputs({
        wires,
        sources,
        runs,
        completions,
        resolveSourcePayload: config.resolveSourcePayload,
        resolveDatatype: config.resolveDatatype,
        handleDatatypes: config.handleDatatypes,
      }),
    [wires, sources, runs, completions, config]
  );
  const plan = React.useMemo(
    () =>
      planMergeVideoRender({
        inputs,
        edits: Timeline ? (isRecord(data.edits) ? data.edits : {}) : undefined,
        editAudio: data.editAudio,
        editTimeline: data.editTimeline,
        seamless: stored.seamless,
        loop: stored.loop,
      }),
    [
      inputs,
      Timeline,
      data.edits,
      data.editAudio,
      data.editTimeline,
      stored.seamless,
      stored.loop,
    ]
  );
  const sourceKey = JSON.stringify(
    inputs.map((input) => [input.edgeId, input.video?.assetId])
  );
  const parsedAudio = Timeline
    ? readEditSequenceAudio(data.editAudio)
    : undefined;
  const invalidAudio = parsedAudio && !parsedAudio.ok;
  const invalidLayout =
    Timeline &&
    data.editTimeline != null &&
    !readEditArrangement(data.editTimeline);

  // Re-read ownership, wires, source assets and settings in the committing turn.
  const readLive = React.useCallback(
    (currentData?: Record<string, unknown>) => {
      const nodes = reactFlow.getNodes();
      const self = nodes.find((node) => node.id === id);
      if (!self) {
        return null;
      }
      const liveIds = new Set(nodes.map((node) => node.id));
      const selfData = currentData ?? self.data;
      const fresh = readMergeVideoData(selfData);
      const liveInputs = resolveMergeVideoInputs({
        wires: mergeWires(reactFlow.getEdges(), id, config.inHandle, (nodeId) =>
          liveIds.has(nodeId)
        ),
        sources: nodes.map((node) => ({
          id: node.id,
          type: node.type,
          data: node.data,
        })),
        runs: $flowRuns.get(),
        completions: $flowLlmCompletions.get(),
        resolveSourcePayload: config.resolveSourcePayload,
        resolveDatatype: config.resolveDatatype,
        handleDatatypes: config.handleDatatypes,
      });
      return {
        stored: fresh,
        sourceKey: JSON.stringify(
          liveInputs.map((input) => [input.edgeId, input.video?.assetId])
        ),
        plan: planMergeVideoRender({
          inputs: liveInputs,
          edits: config.Timeline
            ? isRecord(selfData.edits)
              ? selfData.edits
              : {}
            : undefined,
          editAudio: selfData.editAudio,
          editTimeline: selfData.editTimeline,
          seamless: fresh.seamless,
          loop: fresh.loop,
        }),
      };
    },
    [config, id, reactFlow]
  );

  const [rendering, setRendering] = React.useState(false);
  const [failure, setFailure] = React.useState<{
    key: string;
    error: string;
  } | null>(null);
  const inflight = React.useRef<Inflight | null>(null);

  // One render per key at a time. A newer key aborts the older render; the
  // runner and Render share an in-flight render for the same key.
  const renderVideo = React.useCallback(
    (
      observeWrites: ObserveRenderWrites,
      ready: ReadyPlan,
      seamless: boolean,
      loop: boolean
    ): Promise<NodeRunOutcome> => {
      const current = inflight.current;
      if (current !== null && current.key === ready.renderKey) {
        return current.promise;
      }
      current?.controller.abort();
      const controller = new AbortController();
      setRendering(true);
      const promise = renderMergedVideo({
        inputs: ready.videos,
        edits: ready.edits,
        audio: ready.audio,
        arrangement: ready.arrangement,
        seamless,
        loop,
        joinVideos: config.joinVideos,
        media: observeWrites(controller.signal, () => {
          const live = readLive();
          return (
            isOwner() &&
            live?.plan.kind === "ready" &&
            live.plan.renderKey === ready.renderKey
          );
        }),
        signal: controller.signal,
        now: Date.now,
      }).then((outcome): NodeRunOutcome => {
        const own =
          inflight.current?.controller === controller ? inflight.current : null;
        if (own !== null) {
          inflight.current = null;
          setRendering(false);
        }
        const live = readLive();
        const currentKey =
          live?.plan.kind === "ready" ? live.plan.renderKey : null;
        if (
          outcome.kind === "aborted" ||
          controller.signal.aborted ||
          !own ||
          !isOwner() ||
          currentKey !== ready.renderKey
        ) {
          return {
            ok: false,
            error: own?.stopped
              ? "Render stopped"
              : "A newer join replaced this one",
          };
        }
        if (outcome.kind === "failed") {
          setFailure({ key: ready.renderKey, error: outcome.error });
          return { ok: false, error: outcome.error };
        }
        setFailure(null);
        // A system write: outside any history step, like the generate
        // node's media cursor.
        updateData((node) => {
          const latest = readLive(node.data);
          return isOwner() &&
            latest?.plan.kind === "ready" &&
            latest.plan.renderKey === ready.renderKey
            ? { media: outcome.media, renderKey: ready.renderKey }
            : {};
        });
        return { ok: true };
      });
      inflight.current = {
        key: ready.renderKey,
        controller,
        promise,
        stopped: false,
      };
      return promise;
    },
    [config.joinVideos, updateData, isOwner, readLive]
  );

  const startRender = useTransientCanvasRun(
    "video merging",
    media,
    renderVideo
  );

  React.useEffect(() => () => inflight.current?.controller.abort(), []);
  React.useEffect(() => {
    if (!isOwner()) {
      inflight.current?.controller.abort();
    }
    return lease?.status.listen((status) => {
      if (status !== "owner") {
        inflight.current?.controller.abort();
      }
    });
  }, [lease, isOwner, writerStatus]);

  // The runner re-reads the canvas: in a cascade two runners execute
  // back-to-back with no re-render between them.
  const handleRun = React.useCallback(async (): Promise<NodeRunOutcome> => {
    if (!isOwner()) {
      return { ok: false, error: "This tab is read-only" };
    }
    const live = readLive();
    if (!live) {
      return { ok: false, error: "This node is no longer on the canvas" };
    }
    const { stored: fresh, plan: freshPlan } = live;
    if (freshPlan.kind === "empty") {
      return { ok: false, error: "No video is wired" };
    }
    if (freshPlan.kind === "blocked") {
      return { ok: false, error: freshPlan.error };
    }
    if (freshPlan.kind === "waiting") {
      return { ok: false, error: `Input ${freshPlan.index} has no video yet` };
    }
    if (fresh.media !== null && fresh.renderKey === freshPlan.renderKey) {
      return { ok: true };
    }
    return startRender(freshPlan, fresh.seamless, fresh.loop);
  }, [isOwner, readLive, startRender]);

  useRegisterNodeRunner(id, handleRun);

  const nodeState = getMergeVideoNodeState({
    plan,
    storedKey: stored.renderKey,
    hasMedia: stored.media !== null,
    rendering,
    failure,
  });
  usePublishNodeState(id, nodeState.state);

  // Inputs may still be changing. Wait for Render or a cascade through the runner.
  const owner = writerStatus === "owner";
  const ready = plan.kind === "ready" ? plan : null;
  const complete = nodeState.state === "complete";
  const arrangement = ready?.arrangement;
  // A new wire is added to V1 on open, even after the last clip was deleted.
  const emptyCut =
    arrangement?.edgeIds.every((edge) =>
      arrangement.layout.wires.includes(edge)
    ) &&
    !arrangement.layout.tracks.some((lane) =>
      lane.clips.some((clip) => arrangement.edgeIds.includes(clip.edgeId))
    );
  const canRender =
    !emptyCut &&
    owner &&
    ready !== null &&
    !(stored.media !== null && stored.renderKey === ready.renderKey);
  const render = () => {
    if (canRender) {
      handleRun().catch(() => undefined);
    }
  };
  const stopRender = () => {
    if (Timeline && !isOwner()) {
      return;
    }
    const current = inflight.current;
    if (current !== null) {
      current.stopped = true;
      current.controller.abort();
    }
  };

  const roster = inputs.map((input) => ({
    edgeId: input.edgeId,
    index: input.index,
    label: input.label,
    datatype: input.datatype === "" ? "unknown" : input.datatype,
  }));

  const reorderInputWire = React.useCallback(
    (from: number, to: number) => {
      if (Timeline && !isOwner()) {
        return;
      }
      history.record(
        "Reorder input",
        () => {
          reactFlow.setEdges((edges) =>
            Timeline && !isOwner()
              ? edges
              : [
                  ...moveFaninEdge(
                    edges,
                    id,
                    config.inHandle,
                    (nodeId) => reactFlow.getNode(nodeId) !== undefined,
                    from,
                    to
                  ),
                ]
          );
        },
        { scope: STRUCTURE_SCOPE }
      );
    },
    [config.inHandle, history, id, reactFlow, Timeline, isOwner]
  );

  const detachInputWire = React.useCallback(
    (edgeId: string) => {
      if (Timeline && !isOwner()) {
        return;
      }
      // Returned, not voided: `deleteElements` runs `onBeforeDelete` first.
      history.record(
        "Detach input",
        () => reactFlow.deleteElements({ edges: [{ id: edgeId }] }),
        { scope: STRUCTURE_SCOPE }
      );
    },
    [history, reactFlow, Timeline, isOwner]
  );

  const setSwitch =
    (key: "seamless" | "loop", label: string) => (checked: boolean) => {
      if (Timeline && !isOwner()) {
        return;
      }
      history.record(
        label,
        () =>
          updateData(() => (Timeline && !isOwner() ? {} : { [key]: checked })),
        {
          scope: fieldScope(id, [key]),
        }
      );
    };

  const naming = useNodeName(
    id,
    Timeline ? "editVideo" : "mergeVideo",
    data,
    Timeline ? isOwner : undefined
  ).titleProps;
  const titleNaming =
    Timeline && !owner
      ? {
          ...naming,
          isEditing: false,
        }
      : naming;
  React.useEffect(() => {
    if (Timeline && !owner) {
      naming.onDraftNameChange(undefined);
      naming.onIsEditingChange(false);
    }
  }, [Timeline, owner, naming.onDraftNameChange, naming.onIsEditingChange]);
  const clips = React.useMemo(
    () =>
      ready?.edits
        ? ready.edits.map((edit, i) => ({
            edgeId: inputs[i].edgeId,
            label: inputs[i].label,
            assetId: ready.videos[i].assetId,
            edit,
          }))
        : [],
    [inputs, ready]
  );
  const readyKey = ready?.renderKey ?? null;
  const putEditorBlob = async (blob: Blob) => {
    const valid = () => {
      const live = readLive();
      return (
        isOwner() &&
        live?.sourceKey === sourceKey &&
        live.plan.kind === "ready" &&
        live.plan.renderKey === readyKey
      );
    };
    if (!valid()) {
      throw new DOMException(
        "The editor changed before the recording was stored",
        "AbortError"
      );
    }
    const assetId = await media.put(blob);
    if (!valid()) {
      throw new DOMException(
        "The editor changed while the recording was stored",
        "AbortError"
      );
    }
    return assetId;
  };
  const changeEdit = (change: VideoEditChange) => {
    const live = readLive();
    if (
      !(isOwner() && live) ||
      live.sourceKey !== sourceKey ||
      live.plan.kind !== "ready" ||
      live.plan.renderKey !== readyKey
    ) {
      return;
    }
    const fields = {
      audio: ["editAudio"],
      arrangement: ["editTimeline"],
      resetClipTiming: ["edits"],
      restoreDroppedFrames: ["seamless", "loop"],
    }[change.kind];
    history.record(
      change.label,
      () =>
        updateData((node) => {
          const current = readLive(node.data);
          if (
            !isOwner() ||
            current?.plan.kind !== "ready" ||
            current.plan.renderKey !== readyKey
          ) {
            return {};
          }
          switch (change.kind) {
            case "audio":
              return { editAudio: change.audio };
            case "arrangement":
              return { editTimeline: change.layout };
            case "restoreDroppedFrames":
              return { seamless: false, loop: false };
            case "resetClipTiming": {
              const clip = clips.find((item) => item.edgeId === change.edgeId);
              if (!clip) {
                return {};
              }
              return {
                edits: {
                  ...(isRecord(node.data.edits) ? node.data.edits : {}),
                  [clip.edgeId]: { ...clip.edit, head: 0, tail: 0, points: [] },
                },
              };
            }
            default:
              return {};
          }
        }),
      { scope: fieldScope(id, fields) }
    );
  };
  React.useEffect(
    () => () => {
      const current = inflight.current;
      if (Timeline && current && current.key === readyKey) {
        current.controller.abort();
      }
    },
    [Timeline, readyKey]
  );
  const saveFile = async () => {
    if (
      !stored.media ||
      (!Timeline && (!ready || stored.renderKey !== ready.renderKey))
    ) {
      return;
    }
    try {
      const blob = await media.get(stored.media.assetId);
      if (!blob) {
        throw new Error("The rendered video is no longer stored");
      }
      downloadBlob(blob, stored.media.name);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not download the video"
      );
    }
  };

  const editor = {
    audio: ready?.audio ?? { version: 1, soundtrack: null, effects: [] },
    clips,
    getBlob: media.get,
    layout: ready?.arrangement?.layout,
    loop: stored.loop,
    onChange: changeEdit,
    putBlob: putEditorBlob,
    readOnly: !owner,
    seamless: stored.seamless,
  } satisfies VideoTimelineProps;
  return (
    <Node
      className={Timeline ? "w-80" : "w-72"}
      lifted={dragging}
      state={nodeState.state}
    >
      <Node.Header>
        <Node.Status
          hint={
            Timeline
              ? "Layer videos, trim clips and mix audio on a timeline."
              : "Joins the wired videos, in wire order, into one video."
          }
          label={complete ? "COMPLETE" : ""}
        />
        <div
          className="contents"
          data-slot="node-title-write-root"
          inert={Boolean(Timeline && !owner)}
        >
          <Node.Title {...titleNaming} />
        </div>
        <Node.HeaderActions>
          <NodeCloseButton
            canDelete={Timeline ? isOwner : undefined}
            disabled={Timeline ? !owner : undefined}
          />
        </Node.HeaderActions>
      </Node.Header>

      <Node.Section>
        <Node.Row
          {...DATATYPE_SOCKETS.video}
          binding="fanin"
          emptyHint={
            Timeline
              ? "Connect a video to start editing."
              : "Wire the videos in the order they play."
          }
          faninInputs={roster}
          faninLocked={Timeline ? !owner : undefined}
          handleId={config.inHandle}
          isConnectable={Timeline ? owner : undefined}
          label="Inputs"
          onFaninDetach={detachInputWire}
          onFaninReorder={reorderInputWire}
          required
          socketState={socketStateForRow({
            isRunning: rendering,
            isWired: wires.length > 0,
          })}
          wiredCount={wires.length}
        />
      </Node.Section>

      {!Timeline && (
        <Node.Section className="nodrag nopan">
          <div className="flex items-center justify-between">
            <Label htmlFor={`${id}-seamless`}>Seamless joins</Label>
            <Switch
              checked={stored.seamless}
              disabled={!owner}
              id={`${id}-seamless`}
              onCheckedChange={setSwitch("seamless", "Seamless joins")}
            />
          </div>
          <div className="flex items-center justify-between">
            <Label htmlFor={`${id}-loop`}>Loop</Label>
            <Switch
              checked={stored.loop}
              disabled={!owner}
              id={`${id}-loop`}
              onCheckedChange={setSwitch("loop", "Loop")}
            />
          </div>
        </Node.Section>
      )}

      {/* Keep the launcher at a stable height and mounted across live motion
          preference changes, including while its editor is open. */}
      {Timeline && (
        <Node.Section className="nodrag nopan nowheel pt-0">
          <Timeline
            {...editor}
            history={{
              ...undo,
              undo: () => {
                if (isOwner()) {
                  undo.undo();
                }
              },
              redo: () => {
                if (isOwner()) {
                  undo.redo();
                }
              },
              handleKey: (event) => isOwner() && undo.handleKey(event),
            }}
            key={sourceKey}
            output={{
              canRender,
              rendering,
              render,
              stop: stopRender,
              download: stored.media && !sandbox ? saveFile : undefined,
              current: complete,
              error:
                nodeState.state === "error"
                  ? (nodeState.status ?? undefined)
                  : undefined,
            }}
          />
        </Node.Section>
      )}

      <AnimatePresence initial={false}>
        {invalidLayout && owner && (
          <ExpandBlock key="track-recovery">
            <Node.Section className="nodrag nopan grid gap-2 pt-0">
              <p className="text-meta text-muted-foreground">
                Reset puts the videos back in input order. It keeps your audio
                tracks and source edits. You can undo this change.
              </p>
              <Button
                onClick={() => {
                  if (!isOwner()) {
                    return;
                  }
                  history.record(
                    "Reset video tracks",
                    () =>
                      updateData((node) =>
                        isOwner() &&
                        node.data.editTimeline === data.editTimeline
                          ? { editTimeline: null }
                          : {}
                      ),
                    { scope: fieldScope(id, ["editTimeline"]) }
                  );
                }}
                size="xs"
                variant="outline"
              >
                Reset video tracks
              </Button>
            </Node.Section>
          </ExpandBlock>
        )}
        {invalidAudio && owner && (
          <ExpandBlock key="audio-recovery">
            <Node.Section className="nodrag nopan grid gap-2 pt-0">
              <p className="text-meta text-muted-foreground">
                Reset clears the soundtrack and sound effects while preserving
                clip edits, video inputs, and original recordings. You can undo
                this change.
              </p>
              <Button
                onClick={() => {
                  if (!isOwner()) {
                    return;
                  }
                  const empty = readEditSequenceAudio(undefined);
                  if (empty.ok) {
                    history.record(
                      "Reset sequence audio",
                      () =>
                        updateData((node) =>
                          isOwner() &&
                          JSON.stringify(node.data.editAudio) ===
                            JSON.stringify(data.editAudio)
                            ? { editAudio: empty.audio }
                            : {}
                        ),
                      { scope: fieldScope(id, ["editAudio"]) }
                    );
                  }
                }}
                size="xs"
                variant="outline"
              >
                Reset sequence audio
              </Button>
            </Node.Section>
          </ExpandBlock>
        )}
        {nodeState.status !== null && (
          <ExpandBlock key="status">
            <Node.Section className="pt-0">
              <Node.StatusPanel
                tone={nodeState.state === "error" ? "danger" : "muted"}
              >
                {nodeState.status}
              </Node.StatusPanel>
            </Node.Section>
          </ExpandBlock>
        )}
        {stored.media && (
          <ExpandBlock key="result">
            <Node.Section className="pt-0">
              <p className="text-meta text-muted-foreground tabular-nums">
                {describeMergedVideo(stored.media)}
              </p>
              {Timeline && !sandbox && (
                <Button onClick={saveFile} size="xs" variant="outline">
                  <span className="grid">
                    <span
                      aria-hidden="true"
                      className="invisible col-start-1 row-start-1"
                    >
                      Download previous MP4
                    </span>
                    <span className="col-start-1 row-start-1">
                      {complete ? "Download MP4" : "Download previous MP4"}
                    </span>
                  </span>
                </Button>
              )}
            </Node.Section>
          </ExpandBlock>
        )}
      </AnimatePresence>

      <Node.Section>
        <Node.OutputRow
          {...DATATYPE_SOCKETS.video}
          handleId={config.outHandle}
          label="Video"
          socketState={socketStateForRow({
            isRunning: false,
            isWired: outWired,
          })}
        />
      </Node.Section>

      <Node.RunFooter
        canRun={canRender}
        isRunning={rendering}
        onRun={render}
        onStop={stopRender}
        runLabel="Render"
        runningLabel="Rendering…"
      />
    </Node>
  );
}
