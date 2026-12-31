import {
  applyCompositionAction,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  type CompositionAction,
  Compositor,
  FRAME_PRESET_IDS,
  FRAME_PRESETS,
  Node,
  RatioTileGroup,
  renderComposition,
  StageFrame,
  StageStatus,
  type StageStatusTone,
} from "@splayflo/uikit";
import { ChevronDown, Maximize2 } from "@splayflo/uikit/icons";
import {
  useNodeConnections,
  useNodesData,
  useReactFlow,
  useStore,
} from "@xyflow/react";
import { AnimatePresence } from "motion/react";
import * as React from "react";
import { flushSync } from "react-dom";
import { useCanvasDoc } from "@/canvasDoc/useCanvasDoc";
import { useCanvasHistory } from "@/canvasHistory/CanvasHistoryContext";
import { fieldScope, STRUCTURE_SCOPE } from "@/canvasHistory/scopePresets";
import { unionScopes } from "@/canvasHistory/unionScopes";
import { useObjectHistoryBinding } from "@/canvasHistory/useObjectHistoryBinding";
import { NodeCloseButton } from "@/editor/components/NodeCloseButton/NodeCloseButton";
import { CANVAS_UPDATING } from "@/editor/createLeavePreparation";
import {
  useCanvasWriterStatus,
  useFlowLeavePreparation,
  useFlowWorkBlocked,
} from "@/editor/FlowPersistenceContext";
import { useAssetUrl } from "@/nodes/image/useAssetUrl/useAssetUrl";
import { DATATYPE_SOCKETS } from "@/registry/datatypeSockets.constants";
import { useFlowStorage } from "@/storage/FlowStorageContext";
import { $flowLlmCompletions } from "@/stores/flowLlmCompletions";
import type { NodeRunOutcome } from "@/stores/flowNodeRunners";
import { $flowRuns } from "@/stores/flowRuns";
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
import { applyComposeEdgeWrites } from "./applyComposeEdgeWrites";
import { assembleComposeScene } from "./assembleComposeScene";
import { composeDirections } from "./composeDirections";
import { composeWires } from "./composeWires";
import { composeWiresEqual } from "./composeWiresEqual";
import {
  COMPOSE_HINT,
  COMPOSE_NOTHING_WIRED,
  COMPOSE_OUTPUT_LABELS,
  COMPOSE_SCENE_OBJECT,
  COMPOSE_SETTINGS_UNREADABLE_ISSUE,
} from "./constants";
import { getComposeNodeState } from "./getComposeNodeState";
import { planComposeFromCanvas } from "./planComposeFromCanvas";
import { planComposeRender } from "./planComposeRender";
import { planComposeWrites } from "./planComposeWrites";
import { readComposeData } from "./readComposeData";
import { renderCompose } from "./renderCompose";
import { resolveComposeInputs } from "./resolveComposeInputs";
import type { ComposeNodeConfig, ComposePlan, ImageMediaRef } from "./types";
import { useComposeImages } from "./useComposeImages";
import { withPulledSource } from "./withPulledSource";

type ReadyPlan = Extract<ComposePlan, { kind: "ready" }>;

type Inflight = {
  key: string;
  controller: AbortController;
  promise: Promise<NodeRunOutcome>;
};

const DEFAULT_FRAME = FRAME_PRESET_IDS[0];

const FRAME_ITEMS = FRAME_PRESET_IDS.map((frame) => ({
  value: frame,
  label: frame,
  ratio: FRAME_PRESETS[frame],
}));

export function ComposeNode({
  id,
  data,
  dragging,
  config,
}: {
  id: string;
  data: Record<string, unknown>;
  dragging?: boolean;
  config: ComposeNodeConfig;
}) {
  const reactFlow = useReactFlow();
  const updateData = useUpdateNodeData(id, mergeNodeDataPatch);
  const history = useCanvasHistory();
  const writerStatus = useCanvasWriterStatus();
  const owner = writerStatus === "owner";
  const { media } = useFlowStorage();
  const naming = useNodeName(id, "compose", data).titleProps;
  const canvasDoc = useCanvasDoc();
  const sceneHistory = React.useMemo(
    () => canvasDoc.objectHistory(`${id}:${COMPOSE_SCENE_OBJECT}`),
    [canvasDoc, id]
  );
  const sceneUndo = useObjectHistoryBinding(sceneHistory);
  const draw = config.renderComposition ?? renderComposition;

  // Ranked from the edges array, as Merge Video does: a row's number must
  // match the number in every message.
  const wires = useStore(
    (store) =>
      composeWires(store.edges, id, config.inHandle, (nodeId) =>
        store.nodeLookup.has(nodeId)
      ),
    composeWiresEqual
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
  const cleanWired =
    useNodeConnections({
      handleType: "source",
      handleId: config.cleanOutHandle,
    }).length > 0;
  const directionsWired =
    useNodeConnections({
      handleType: "source",
      handleId: config.directionsOutHandle,
    }).length > 0;

  const stored = readComposeData(data);
  const inputs = resolveComposeInputs({
    wires,
    sources,
    runs,
    completions,
    resolveSourcePayload: config.resolveSourcePayload,
    resolveDatatype: config.resolveDatatype,
    handleDatatypes: config.handleDatatypes,
  });
  const scene =
    stored.fields === null ? null : assembleComposeScene(stored.fields, inputs);
  const plan = planComposeRender({ scene, inputs });
  const directions = composeDirections(data);

  const [rendering, setRendering] = React.useState(false);
  const [failure, setFailure] = React.useState<{
    key: string;
    error: string;
  } | null>(null);
  const inflight = React.useRef<Inflight | null>(null);
  const [editing, setEditing] = React.useState(false);
  const canEnter = owner && plan.kind === "ready";
  React.useEffect(() => {
    if (canEnter && config.takeEditorEntry?.(id)) {
      setEditing(true);
    }
  }, [canEnter, config, id]);
  // A scene that stops reading closes the editor for good, so it never comes
  // back by itself when the scene reads again. Set while rendering, no effect.
  if (editing && scene === null) {
    setEditing(false);
  }
  const images = useComposeImages(inputs, editing, media.get);
  const preview = useAssetUrl(stored.render?.image.assetId);
  const preparation = useFlowLeavePreparation();
  const workBlocked = useFlowWorkBlocked();

  // One render per key at a time. A newer key aborts the older render; the
  // runner and the card's own render share an in-flight render for the same key.
  const startRender = React.useCallback(
    (ready: ReadyPlan): Promise<NodeRunOutcome> => {
      const current = inflight.current;
      if (
        current !== null &&
        current.key === ready.renderKey &&
        !current.controller.signal.aborted
      ) {
        return current.promise;
      }
      const finish = preparation?.begin("Compose rendering");
      if (finish === null) {
        return Promise.resolve({ ok: false, error: CANVAS_UPDATING });
      }
      current?.controller.abort();
      const controller = new AbortController();
      setRendering(true);
      const promise = renderCompose({
        scene: ready.scene,
        inputs: ready.inputs,
        media,
        draw,
        signal: controller.signal,
        now: Date.now,
      })
        .then((outcome): NodeRunOutcome => {
          const own =
            inflight.current?.controller === controller
              ? inflight.current
              : null;
          if (own !== null) {
            inflight.current = null;
            setRendering(false);
          }
          if (outcome.kind === "aborted") {
            return { ok: false, error: "A newer render replaced this one" };
          }
          if (outcome.kind === "failed") {
            setFailure({ key: ready.renderKey, error: outcome.error });
            if (outcome.localWriteFailure) {
              finish?.(
                new Error(
                  "Could not save the Compose render. Render it again before updating."
                )
              );
            }
            return { ok: false, error: outcome.error };
          }
          setFailure(null);
          // A system write, outside any history step. Flushed: a cascade calls
          // the next runner as soon as this one resolves, and that runner reads
          // the canvas before React would apply a queued write.
          flushSync(() =>
            updateData({ render: outcome.render, renderKey: ready.renderKey })
          );
          return { ok: true };
        })
        .finally(() => finish?.());
      inflight.current = {
        key: ready.renderKey,
        controller,
        promise,
      };
      return promise;
    },
    [draw, media, preparation, updateData]
  );

  React.useEffect(() => () => inflight.current?.controller.abort(), []);

  const readCanvas = React.useCallback(
    () =>
      planComposeFromCanvas({
        nodes: reactFlow.getNodes(),
        edges: reactFlow.getEdges(),
        nodeId: id,
        config,
        runs: $flowRuns.get(),
        completions: $flowLlmCompletions.get(),
      }),
    [config, id, reactFlow]
  );

  // The runner re-reads the canvas: in a cascade two runners execute
  // back-to-back with no re-render between them.
  const handleRun = React.useCallback(async (): Promise<NodeRunOutcome> => {
    if (writerStatus !== "owner") {
      return { ok: false, error: "This tab is read-only" };
    }
    const fresh = readCanvas();
    if (fresh.plan.kind === "empty") {
      return { ok: false, error: "Nothing to compose" };
    }
    if (fresh.plan.kind === "blocked") {
      return { ok: false, error: fresh.plan.error };
    }
    if (fresh.plan.kind === "waiting") {
      return { ok: false, error: fresh.plan.message };
    }
    if (
      fresh.stored.render !== null &&
      fresh.stored.renderKey === fresh.plan.renderKey
    ) {
      return { ok: true };
    }
    return startRender(fresh.plan);
  }, [readCanvas, startRender, writerStatus]);

  useRegisterNodeRunner(id, handleRun);

  const nodeState = getComposeNodeState({
    plan,
    storedKey: stored.renderKey,
    hasRender: stored.render !== null,
    rendering,
    failure,
  });
  usePublishNodeState(id, nodeState.state);

  // Render as soon as the scene is ready and out of date so a wired image
  // shows at once. Defer slider changes until the editor closes to avoid
  // rendering each step. Retry a failed key only after the scene changes
  // or the editor closes.
  React.useEffect(() => {
    if (!owner || editing || workBlocked || plan.kind !== "ready") {
      return;
    }
    if (stored.render !== null && stored.renderKey === plan.renderKey) {
      return;
    }
    if (
      failure?.key === plan.renderKey ||
      inflight.current?.key === plan.renderKey
    ) {
      return;
    }
    startRender(plan).catch(() => undefined);
  });

  // A pull keeps the picture as an ordinary file, so a picture only this
  // device holds (another Compose's render, Parallax Scene's frames) uploads
  // and every device can show the layer.
  const pullCopy = React.useCallback(
    async (picture: ImageMediaRef): Promise<Error | undefined> => {
      try {
        const blob = await media.get(picture.assetId);
        if (blob === undefined) {
          console.warn("compose: the pulled picture is not on this device");
          return new Error(
            "The Compose picture is unavailable on this device. Try pulling it again."
          );
        }
        await media.put(blob);
        return;
      } catch (cause) {
        console.warn("compose: could not keep the pulled picture", cause);
        return new Error(
          "Could not save the Compose picture. Try pulling it again."
        );
      }
    },
    [media]
  );

  const pulling = React.useRef(new Set<string>());
  const [failedPulls, setFailedPulls] = React.useState(
    () =>
      new Map<
        string,
        { assetId: string; renderKey: string | null; error: string }
      >()
  );
  const pullPicture = React.useCallback(
    async (
      edgeId: string,
      picture: ImageMediaRef,
      renderKey: string | null,
      initial: boolean
    ): Promise<void> => {
      if (pulling.current.has(edgeId)) {
        return;
      }
      const finish = preparation?.begin("the Compose picture");
      if (finish === null) {
        return;
      }
      pulling.current.add(edgeId);
      try {
        const failure = await pullCopy(picture);
        if (failure !== undefined) {
          setFailedPulls((previous) =>
            new Map(previous).set(edgeId, {
              assetId: picture.assetId,
              renderKey,
              error: failure.message,
            })
          );
          finish?.(failure);
          return;
        }
        setFailedPulls((previous) => {
          if (!previous.has(edgeId)) {
            return previous;
          }
          const next = new Map(previous);
          next.delete(edgeId);
          return next;
        });
        const project = () =>
          reactFlow.setEdges((edges) =>
            withPulledSource(edges, edgeId, picture, initial, renderKey)
          );
        if (initial) {
          project();
        } else {
          history.record("Pull new picture", project, {
            scope: STRUCTURE_SCOPE,
          });
        }
      } finally {
        pulling.current.delete(edgeId);
        finish?.();
      }
    },
    [history, preparation, pullCopy, reactFlow]
  );
  const failedPull = (input: (typeof inputs)[number]) => {
    const failed = failedPulls.get(input.edgeId);
    return failed?.assetId === input.upstream?.assetId &&
      failed?.renderKey === input.upstreamKey
      ? failed
      : undefined;
  };

  // A new wire takes its first available picture outside undo. A failed
  // copy leaves the wire untouched and offers an explicit retry.
  React.useEffect(() => {
    if (!owner || workBlocked || preparation?.isBlocked()) {
      return;
    }
    for (const input of inputs) {
      const wire = wires.find((candidate) => candidate.edgeId === input.edgeId);
      const { edgeId, upstream, upstreamKey } = input;
      if (
        input.skipped !== null ||
        upstream === null ||
        wire === undefined ||
        wire.pulled !== null ||
        failedPull(input) !== undefined
      ) {
        continue;
      }
      pullPicture(edgeId, upstream, upstreamKey, true).catch(() => undefined);
    }
  });

  const closeEditor = () => {
    setFailure(null);
    setEditing(false);
  };

  // Each editor action is applied to the canvas as it is now, never to the
  // scene this card last rendered with: a slider sends actions faster than
  // React renders. Its writes are flushed, so the next action's
  // `getNodes()`/`getEdges()` read them: React Flow only queues `setNodes`
  // and `setEdges`, and applies them in a layout effect after a render. One
  // action is one step; a gesture's actions coalesce.
  const applyAction = React.useCallback(
    (action: CompositionAction) => {
      const before = owner ? readCanvas().scene : null;
      if (before !== null) {
        const after = applyCompositionAction(before, action);
        if (after !== before) {
          const writes = planComposeWrites(before, after, action);
          const dataKeys = Object.keys(writes.data);
          const edgesChange =
            Object.keys(writes.layers).length > 0 ||
            writes.removed.length > 0 ||
            writes.move !== null;
          let scope = fieldScope(id, dataKeys);
          if (edgesChange) {
            scope =
              dataKeys.length > 0
                ? unionScopes(scope, STRUCTURE_SCOPE)
                : STRUCTURE_SCOPE;
          }
          history.record(
            "Edit composition",
            () =>
              flushSync(() => {
                if (dataKeys.length > 0) {
                  updateData(writes.data);
                }
                if (edgesChange) {
                  reactFlow.setEdges((edges) =>
                    applyComposeEdgeWrites(
                      edges,
                      id,
                      config.inHandle,
                      (nodeId) => reactFlow.getNode(nodeId) !== undefined,
                      writes
                    )
                  );
                }
              }),
            {
              scope,
              ...(action.gesture
                ? { coalesceKey: `${id}:${action.gesture.id}` }
                : {}),
            }
          );
        }
      }
      if (action.gesture?.final) {
        history.breakCoalescing();
      }
    },
    [config.inHandle, history, id, owner, reactFlow, readCanvas, updateData]
  );

  const setFrame = (value: string) => {
    const frame = FRAME_PRESET_IDS.find((preset) => preset === value);
    if (frame) {
      applyAction({ type: "frame.set", frame });
    }
  };

  const reorderInputWire = React.useCallback(
    (from: number, to: number) => {
      history.record(
        "Reorder input",
        () => {
          reactFlow.setEdges((edges) => [
            ...moveFaninEdge(
              edges,
              id,
              config.inHandle,
              (nodeId) => reactFlow.getNode(nodeId) !== undefined,
              from,
              to
            ),
          ]);
        },
        { scope: STRUCTURE_SCOPE }
      );
    },
    [config.inHandle, history, id, reactFlow]
  );

  const detachInputWire = React.useCallback(
    (edgeId: string) => {
      // Returned, not voided: `deleteElements` runs `onBeforeDelete` first.
      history.record(
        "Detach input",
        () => reactFlow.deleteElements({ edges: [{ id: edgeId }] }),
        { scope: STRUCTURE_SCOPE }
      );
    },
    [history, reactFlow]
  );

  // With no render stored, the stage stands in for the picture at the frame's
  // shape and says why it is empty, so the line below it is not said twice.
  let stageTone: StageStatusTone = "idle";
  if (nodeState.state === "error") {
    stageTone = "danger";
  } else if (rendering || plan.kind === "waiting") {
    stageTone = "busy";
  }

  const roster = inputs.map((input) => {
    const failure = failedPull(input);
    return {
      edgeId: input.edgeId,
      index: input.index,
      label: input.label,
      datatype: input.datatype === "" ? "unknown" : input.datatype,
      ...(input.unreadable
        ? { issue: COMPOSE_SETTINGS_UNREADABLE_ISSUE }
        : failure === undefined
          ? {}
          : { issue: failure.error }),
      ...(owner &&
      (input.changed || failure !== undefined) &&
      input.upstream !== null
        ? {
            refresh: {
              onRefresh: () => {
                const { upstream } = input;
                if (upstream !== null) {
                  pullPicture(
                    input.edgeId,
                    upstream,
                    input.upstreamKey,
                    false
                  ).catch(() => undefined);
                }
              },
            },
          }
        : {}),
    };
  });

  return (
    <Node className="w-72" lifted={dragging} state={nodeState.state}>
      <Node.Header>
        <Node.Status
          hint={COMPOSE_HINT}
          label={nodeState.state === "complete" ? "COMPLETE" : ""}
        />
        <Node.Title {...naming} />
        <Node.HeaderActions>
          <Node.Action
            aria-label="Edit"
            disabled={scene === null}
            onClick={() => setEditing(true)}
            shape="icon"
          >
            <Maximize2 aria-hidden />
          </Node.Action>
          <NodeCloseButton />
        </Node.HeaderActions>
      </Node.Header>

      <Node.Section>
        <Node.Row
          {...DATATYPE_SOCKETS.image}
          binding="fanin"
          emptyHint="Wire the images, bottom layer first."
          faninInputs={roster}
          faninLocked={rendering}
          handleId={config.inHandle}
          label="Inputs"
          onFaninDetach={detachInputWire}
          onFaninReorder={reorderInputWire}
          socketState={socketStateForRow({
            isRunning: rendering,
            isWired: wires.length > 0,
          })}
          wiredCount={wires.length}
        />
      </Node.Section>

      {preview.src ? (
        <Node.Section className="nodrag nopan">
          <button
            aria-label="Edit the composition"
            className="block w-full"
            disabled={scene === null}
            // A pointer opens it with a double-click (one click selects the
            // card); Enter and Space send a click whose `detail` is 0.
            onClick={(event) => {
              if (event.detail === 0) {
                setEditing(true);
              }
            }}
            onDoubleClick={() => setEditing(true)}
            type="button"
          >
            <img
              alt="Composition preview"
              className="h-auto w-full rounded-md"
              height={stored.render?.image.height}
              src={preview.src}
              width={stored.render?.image.width}
            />
          </button>
        </Node.Section>
      ) : null}

      {stored.render === null ? (
        <Node.Section>
          <StageFrame
            bare
            size={FRAME_PRESETS[scene?.frame ?? DEFAULT_FRAME]}
            sized={false}
          >
            <StageStatus
              title={nodeState.status ?? COMPOSE_NOTHING_WIRED}
              tone={stageTone}
            />
          </StageFrame>
        </Node.Section>
      ) : null}

      <Node.Section className="nodrag nopan">
        <RatioTileGroup
          disabled={!owner || scene === null}
          items={FRAME_ITEMS}
          onValueChange={setFrame}
          value={scene?.frame ?? ""}
        />
      </Node.Section>

      {nodeState.status === null || stored.render === null ? null : (
        <Node.Section className="pt-0">
          <Node.StatusPanel
            tone={nodeState.state === "error" ? "danger" : "muted"}
          >
            {nodeState.status}
          </Node.StatusPanel>
        </Node.Section>
      )}

      {directions === undefined ? null : (
        <Node.Section className="nodrag nopan">
          <Collapsible>
            <CollapsibleTrigger>
              Directions
              <ChevronDown aria-hidden className="size-3" />
            </CollapsibleTrigger>
            <CollapsibleContent>
              <p className="whitespace-pre-wrap pt-2 text-meta text-muted-foreground">
                {directions}
              </p>
            </CollapsibleContent>
          </Collapsible>
        </Node.Section>
      )}

      <Node.Section>
        <Node.OutputRow
          {...DATATYPE_SOCKETS.image}
          handleId={config.outHandle}
          label={COMPOSE_OUTPUT_LABELS.image}
          socketState={socketStateForRow({
            isRunning: false,
            isWired: outWired,
          })}
        />
        <Node.OutputRow
          {...DATATYPE_SOCKETS.image}
          handleId={config.cleanOutHandle}
          label={COMPOSE_OUTPUT_LABELS.clean}
          socketState={socketStateForRow({
            isRunning: false,
            isWired: cleanWired,
          })}
        />
        <Node.OutputRow
          {...DATATYPE_SOCKETS.markdown}
          handleId={config.directionsOutHandle}
          label={COMPOSE_OUTPUT_LABELS.directions}
          socketState={socketStateForRow({
            isRunning: false,
            isWired: directionsWired,
          })}
        />
      </Node.Section>

      <AnimatePresence>
        {editing && scene !== null ? (
          <Compositor
            canRedo={sceneUndo.canRedo}
            canUndo={sceneUndo.canUndo}
            images={images}
            key="compositor"
            onAction={applyAction}
            onClose={closeEditor}
            onHistoryKey={sceneUndo.handleKey}
            onRedo={sceneUndo.redo}
            onUndo={sceneUndo.undo}
            readOnly={!owner}
            scene={scene}
            title={naming.name === "" ? "Compose" : naming.name}
          />
        ) : null}
      </AnimatePresence>
    </Node>
  );
}
