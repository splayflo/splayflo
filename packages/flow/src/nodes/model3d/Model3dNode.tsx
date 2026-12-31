import { useStore as useNanoStore } from "@nanostores/react";
import {
  llmMockEnabled,
  type Model3dSettingsValues,
  Node,
  type NodeState,
  VersionPicker,
} from "@splayflo/uikit";
import {
  MAX_REQUEST_BODY_BYTES,
  model3dDiagnosticMessage,
} from "@splayflo/wire";
import {
  type Edge,
  useNodeConnections,
  useNodesData,
  useReactFlow,
  useStore,
  useUpdateNodeInternals,
} from "@xyflow/react";
import * as React from "react";
import { flushSync } from "react-dom";
import type { MediaRef } from "@/assets/types";
import { useCanvasHistory } from "@/canvasHistory/CanvasHistoryContext";
import { fieldScope } from "@/canvasHistory/scopePresets";
import { NodeCloseButton } from "@/editor/components/NodeCloseButton/NodeCloseButton";
import { useFlowCanvasId } from "@/editor/FlowCanvasContext";
import { useSandboxMode } from "@/editor/FlowInteractionContext";
import { useCanvasWriterStatus } from "@/editor/FlowPersistenceContext";
import { selectedLlmHistoryVersion } from "@/llmHistory/selectedLlmHistoryVersion";
import {
  MODEL_BATCH_OPEN_ERROR,
  MODEL_JOB_NEEDS_ATTENTION_ERROR,
  READ_ONLY_CANVAS_ERROR,
  RUNNING_ELSEWHERE_LABEL,
} from "@/nodes/llm/constants";
import type { GenerationRunOutcome } from "@/nodes/llm/generation/createGenerationController";
import { modelAccessIssue } from "@/nodes/llm/modelAccessIssue";
import { useLlmHistory } from "@/nodes/llm/useLlmHistory/useLlmHistory";
import { useMediaJobBatch } from "@/nodes/llm/useMediaJobBatch/useMediaJobBatch";
import { versionDetailsFor } from "@/nodes/llm/versionDetailsFor";
import { videoVersionOptions } from "@/nodes/llm/videoVersionOptions";
import {
  RUNNING_PHASES,
  UPSCALE_MESSAGES,
} from "@/nodes/videoUpscale/constants";
import { useFlowStorage } from "@/storage/FlowStorageContext";
import { $flowLlmCompletions } from "@/stores/flowLlmCompletions";
import { flowLlmHistoryFor } from "@/stores/flowLlmHistories";
import { ABORTED_ERROR, type NodeRunOutcome } from "@/stores/flowNodeRunners";
import { $flowRuns } from "@/stores/flowRuns";
import { $modelCatalog } from "@/stores/modelCatalog";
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
import { buildModel3dSubmit } from "./buildModel3dSubmit";
import { checkModel3dSettings } from "./checkModel3dSettings";
import {
  MODEL3D_KIND,
  MODEL3D_MESSAGES,
  MODEL3D_MODEL_REFS,
  MODEL3D_PROMPT_IN,
  SAM_MIN_SHORT_SIDE_PX,
} from "./constants";
import { effectiveModel3dSettings } from "./effectiveModel3dSettings";
import { estimateModel3dCost } from "./estimateModel3dCost";
import { findModel3dOperations } from "./findModel3dOperations";
import { formatModel3dCost } from "./formatModel3dCost";
import { getModel3dNodeState } from "./getModel3dNodeState";
import { Model3dCard } from "./Model3dCard";
import { model3dDownloadName } from "./model3dDownloadName";
import { model3dPictureProblem } from "./model3dPictureProblem";
import { model3dPictureSource } from "./model3dPictureSource";
import { model3dSubmissionSettings } from "./model3dSubmissionSettings";
import { readModel3dData } from "./readModel3dData";
import type {
  Model3dInputWire,
  Model3dModelRef,
  Model3dNodeConfig,
} from "./types";

type ModelRef = Extract<MediaRef, { kind: "model" }>;
const DEMO_RUN_DISABLED = "Runs are disabled in this demo.";

const sameWires = (
  a: readonly Model3dInputWire[],
  b: readonly Model3dInputWire[]
) =>
  a.length === b.length &&
  a.every(
    (wire, index) =>
      wire.source === b[index]?.source &&
      wire.sourceHandle === b[index]?.sourceHandle
  );

function wiresAt(
  edges: readonly Edge[],
  id: string,
  handle: string
): Model3dInputWire[] {
  return edges
    .filter((edge) => edge.target === id && edge.targetHandle === handle)
    .map((edge) => ({
      source: edge.source,
      sourceHandle: edge.sourceHandle ?? null,
    }));
}

function readWiredPrompt(
  wires: readonly Model3dInputWire[],
  resolve: (wire: Model3dInputWire) => unknown
): { text: string; error: string | null } | null {
  if (wires.length > 1) {
    return { text: "", error: MODEL3D_MESSAGES.multiplePrompts };
  }
  const wire = wires[0];
  if (wire === undefined) {
    return null;
  }
  const value = resolve(wire);
  const text = typeof value === "string" ? value.trim() : "";
  return { text, error: text === "" ? MODEL3D_MESSAGES.promptMissing : null };
}

const STATE_LABELS = {
  idle: "IDLE",
  ready: "READY",
  running: "RUNNING",
  complete: "COMPLETE",
  error: "ERROR",
  dirty: "STALE",
} satisfies Record<NodeState, string>;

export function Model3dNode({
  id,
  data,
  dragging,
  config,
}: {
  id: string;
  data: Record<string, unknown>;
  dragging: boolean;
  config: Model3dNodeConfig;
}) {
  const reactFlow = useReactFlow();
  const updateData = useUpdateNodeData(id, mergeNodeDataPatch);
  const history = useCanvasHistory();
  const writerStatus = useCanvasWriterStatus();
  const sandbox = useSandboxMode();
  const owner = writerStatus === "owner";
  const { media } = useFlowStorage();
  const canvasId = useFlowCanvasId();
  const catalog = useNanoStore($modelCatalog);

  const wires = useStore(
    (state) => wiresAt(state.edges, id, config.inHandle),
    sameWires
  );
  const promptWires = useStore(
    (state) => wiresAt(state.edges, id, MODEL3D_PROMPT_IN),
    sameWires
  );
  const sourceIds = React.useMemo(
    () => [...new Set([...wires, ...promptWires].map(({ source }) => source))],
    [wires, promptWires]
  );
  const sourceNodes = useNodesData(sourceIds);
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
  const resolveWire = (wire: Model3dInputWire) => {
    const node = sourceNodes.find(
      ({ id: sourceId }) => sourceId === wire.source
    );
    return node && isRecord(node.data)
      ? config.resolveSourcePayload(
          { id: node.id, data: node.data },
          wire.sourceHandle,
          runs,
          completions
        )
      : undefined;
  };
  const source = model3dPictureSource(wires, resolveWire);
  const wiredPrompt = readWiredPrompt(promptWires, resolveWire);
  const outWired =
    useNodeConnections({ handleType: "source", handleId: config.outHandle })
      .length > 0;

  const stored = readModel3dData(data);
  const operations = findModel3dOperations(catalog.models);
  const found = operations.find((item) => item.modelRef === stored.modelRef);
  const sam =
    !stored.unlistedModel && stored.modelRef === MODEL3D_MODEL_REFS.sam;
  const meshy = stored.modelRef === MODEL3D_MODEL_REFS.meshy;
  const showPromptSocket = sam || wiredPrompt !== null;
  const updateNodeInternals = useUpdateNodeInternals();
  React.useEffect(() => {
    updateNodeInternals(id);
  }, [id, showPromptSocket, updateNodeInternals]);
  const settings = effectiveModel3dSettings(
    stored.settings,
    meshy ? stored.meshySettings : undefined
  );
  const ruleCheck = checkModel3dSettings(stored.modelRef, settings);
  const settingsProblem =
    sam && wiredPrompt !== null
      ? wiredPrompt.error
      : ruleCheck.ok
        ? null
        : ruleCheck.reason;
  const pictureProblem = model3dPictureProblem(source, stored.modelRef);

  // Versions and jobs: the same hooks a Generate video node uses.
  const llmHistory = useLlmHistory({
    canvasId,
    nodeId: id,
    modality: "model",
    notify: config.notify,
    onProjectMedia: (projected) =>
      reactFlow.updateNodeData(id, { media: projected }),
  });
  // The file the last landed version holds; set once a run's version lands.
  const committedModel = React.useRef<ModelRef | null>(null);
  const mediaBatch = useMediaJobBatch({
    generation: config.generation,
    projectMedia: (media) =>
      flushSync(() => reactFlow.updateNodeData(id, { media })),
    nodeId: id,
    data,
    modality: "model",
    adapter: config.adapter,
    history: llmHistory.history,
    historyHydrated: llmHistory.isHydrated,
    liveModalityMatches: true,
    onMediaCommitted: async (jobId, ref, context, mock) => {
      const meshyFilingError =
        context.gen?.modelRef === MODEL3D_MODEL_REFS.meshy
          ? model3dDiagnosticMessage("model3d_filing")
          : undefined;
      if (!llmHistory.isHydrated) {
        return {
          ok: false,
          error: meshyFilingError ?? UPSCALE_MESSAGES.historyNotReady,
        };
      }
      const version = videoVersionOptions(jobId, context, mock, Date.now());
      if (!version.ok) {
        return { ok: false, error: version.error };
      }
      try {
        const outcome = await llmHistory.appendMediaVersion(
          ref,
          version.options
        );
        if (outcome.ok && ref.kind === "model") {
          committedModel.current = ref;
        }
        return !outcome.ok && meshyFilingError
          ? { ok: false, error: meshyFilingError }
          : outcome;
      } catch (cause) {
        return {
          ok: false,
          error:
            meshyFilingError ??
            (cause instanceof Error ? cause.message : "History write failed"),
        };
      }
    },
    selectBatchWinner: async (batchId) =>
      await llmHistory.selectNewestVersion(batchId),
    notify: config.notify,
  });

  // The runner: from the canvas as it is now, never a stale closure. Run
  // always submits a new job; a cascade's visit submits only when the node
  // holds no model, and otherwise answers at once.
  const submitNew = async (
    dataNow: ReturnType<typeof readModel3dData>
  ): Promise<GenerationRunOutcome> => {
    if (sandbox) {
      return { ok: false, error: DEMO_RUN_DISABLED };
    }
    if (mediaBatch.hasActiveBatch) {
      return { ok: false, error: MODEL_BATCH_OPEN_ERROR };
    }
    if (mediaBatch.blocksNewRun) {
      return { ok: false, error: MODEL_JOB_NEEDS_ATTENTION_ERROR };
    }
    if (!llmHistory.isHydrated || llmHistory.unreadableReason !== null) {
      return { ok: false, error: UPSCALE_MESSAGES.historyNotReady };
    }
    const operation = findModel3dOperations($modelCatalog.get().models).find(
      (item) => item.modelRef === dataNow.modelRef
    );
    if (dataNow.unlistedModel || operation === undefined) {
      return { ok: false, error: MODEL3D_MESSAGES.notInCatalog };
    }
    const access = modelAccessIssue(
      $modelCatalog.get(),
      "model",
      dataNow.modelRef,
      operation.operation.operationId
    );
    if (access) {
      return { ok: false, error: access };
    }
    const edges = reactFlow.getEdges();
    const resolveCurrentWire = (wire: Model3dInputWire) => {
      const node = reactFlow.getNode(wire.source);
      return node && isRecord(node.data)
        ? config.resolveSourcePayload(
            { id: node.id, data: node.data },
            wire.sourceHandle,
            $flowRuns.get(),
            $flowLlmCompletions.get()
          )
        : undefined;
    };
    const sourceNow = model3dPictureSource(
      wiresAt(edges, id, config.inHandle),
      resolveCurrentWire
    );
    const issue = model3dPictureProblem(sourceNow, dataNow.modelRef);
    if (issue !== null || sourceNow.kind !== "picture") {
      return { ok: false, error: issue ?? MODEL3D_MESSAGES.sourceMissing };
    }
    const forSam = dataNow.modelRef === MODEL3D_MODEL_REFS.sam;
    const promptNow = forSam
      ? readWiredPrompt(
          wiresAt(edges, id, MODEL3D_PROMPT_IN),
          resolveCurrentWire
        )
      : null;
    if (promptNow !== null && promptNow.error !== null) {
      return { ok: false, error: promptNow.error };
    }
    const forMeshy = dataNow.modelRef === MODEL3D_MODEL_REFS.meshy;
    const runSettings = effectiveModel3dSettings(
      {
        ...dataNow.settings,
        object: promptNow?.text ?? dataNow.settings.object,
      },
      forMeshy ? dataNow.meshySettings : undefined
    );
    const problem = checkModel3dSettings(dataNow.modelRef, runSettings);
    if (!problem.ok) {
      return { ok: false, error: problem.reason };
    }
    const prompt = forSam
      ? runSettings.object
      : forMeshy &&
          runSettings.shouldTexture &&
          runSettings.textureModel !== "meshy-n1"
        ? (runSettings.texturePrompt ?? null)
        : null;
    const input = buildModel3dSubmit({
      operation: operation.operation,
      source: sourceNow.image,
      object: prompt,
      settings: model3dSubmissionSettings(dataNow.modelRef, runSettings),
      mock: llmMockEnabled(),
    });
    const cap = operation.operation.constraints.request.maxBytes;
    committedModel.current = null;
    const outcome = await mediaBatch.run({
      version: 2,
      modality: "model",
      input,
      generateSeed: forSam,
      maxRequestBytes:
        cap.kind === "known" ? cap.value : MAX_REQUEST_BODY_BYTES,
      runCount: 1,
      gen: {
        modality: "model",
        settings: {},
        operationSettings: input.manifest.settings.map((setting) => ({
          ...setting,
        })),
        inputAssetIds: [sourceNow.image.assetId],
        modelRef: dataNow.modelRef,
        modelName: operation.modelName,
        operation: operation.operation.operationId,
      },
    });
    if (!outcome.ok) {
      return outcome;
    }
    // A cascade calls the next runner as soon as this one resolves, before
    // React renders, and the history's projection (`onProjectMedia`, a plain
    // `updateNodeData`) is still in React Flow's queue then: Model View's
    // runner would read no model after a paid run. So the landed version is
    // written flushed here, as Compose and Parallax Scene write their results
    // (spec, "3D Model, after the split"). The projection later writes the
    // same ref: the selected version's, read from the history store, which
    // holds it once the append and the selection have answered.
    if (committedModel.current !== null) {
      const record = flowLlmHistoryFor(canvasId, id);
      const selectedNow =
        record === null ? null : selectedLlmHistoryVersion(record);
      const landed = selectedNow?.media;
      if (landed?.kind === "model") {
        flushSync(() => reactFlow.updateNodeData(id, { media: landed }));
      }
    }
    return outcome;
  };
  const handleRun = async (always: boolean): Promise<GenerationRunOutcome> => {
    if (writerStatus !== "owner") {
      return { ok: false, error: READ_ONLY_CANVAS_ERROR };
    }
    const nodeNow = reactFlow.getNode(id);
    if (!(nodeNow && isRecord(nodeNow.data))) {
      return { ok: false, error: ABORTED_ERROR };
    }
    const snapshot = readModel3dData(nodeNow.data);
    if (snapshot.media !== null && !always) {
      return { ok: true };
    }
    return await submitNew(snapshot);
  };
  // A Run's error stays until a later run starts or succeeds, or a setting changes.
  const [runError, setRunError] = React.useState<string | null>(null);
  const runNode = async (always: boolean): Promise<NodeRunOutcome> => {
    setRunError(null);
    const outcome = await handleRun(always);
    if (
      !(outcome.ok || outcome.fromFinalizedBatch) &&
      outcome.error &&
      outcome.error !== ABORTED_ERROR
    ) {
      setRunError(outcome.error);
    }
    return outcome;
  };
  useRegisterNodeRunner(id, () => runNode(false));
  const run = () => {
    runNode(true).catch((cause) =>
      setRunError(cause instanceof Error ? cause.message : "Run failed")
    );
  };

  // What the card shows.
  const running = RUNNING_PHASES.includes(mediaBatch.phase);
  const nodeState = getModel3dNodeState({
    source: wires.length === 0 ? "unwired" : source.kind,
    media: stored.media,
    running,
  });
  usePublishNodeState(id, nodeState);

  const unavailable = stored.unlistedModel
    ? "The saved model is no longer listed. Choose another model."
    : (modelAccessIssue(
        catalog,
        "model",
        stored.modelRef,
        found?.operation.operationId
      ) ?? (found === undefined ? MODEL3D_MESSAGES.notInCatalog : null));
  const error = mediaBatch.error ?? runError;
  const smallPictureNotice =
    sam &&
    source.kind === "picture" &&
    Math.min(source.image.width, source.image.height) < SAM_MIN_SHORT_SIDE_PX
      ? MODEL3D_MESSAGES.smallPicture
      : null;
  const cost = stored.unlistedModel
    ? null
    : formatModel3dCost(estimateModel3dCost(stored.modelRef, settings));
  const canRun =
    !sandbox &&
    owner &&
    source.kind === "picture" &&
    pictureProblem === null &&
    unavailable === null &&
    settingsProblem === null &&
    !mediaBatch.hasActiveBatch &&
    !mediaBatch.blocksNewRun &&
    llmHistory.isHydrated &&
    llmHistory.unreadableReason === null;

  const changeSettings = (
    patch: Partial<Model3dSettingsValues>,
    label: string
  ) => {
    setRunError(null);
    history.record(
      label,
      () => {
        const nodeNow = reactFlow.getNode(id);
        const current = readModel3dData(
          nodeNow !== undefined && isRecord(nodeNow.data) ? nodeNow.data : {}
        );
        if (meshy) {
          updateData({ meshySettings: { ...current.meshySettings, ...patch } });
        } else {
          updateData({ settings: { ...current.settings, ...patch } });
        }
      },
      { scope: fieldScope(id, [meshy ? "meshySettings" : "settings"]) }
    );
  };
  const changeModel = (modelRef: Model3dModelRef) => {
    setRunError(null);
    history.record("Change model", () => updateData({ modelRef }), {
      scope: fieldScope(id, ["modelRef"]),
    });
  };
  const selected = llmHistory.selectedVersion;
  const downloadName = selected === null ? null : model3dDownloadName(selected);
  const download =
    selected?.media === undefined || downloadName === null
      ? null
      : {
          label:
            selected.media.mime === "model/gltf-binary"
              ? MODEL3D_MESSAGES.downloadGlb
              : MODEL3D_MESSAGES.downloadFbx,
          onSelect: () => {
            media
              .get(selected.media?.assetId ?? "")
              .then((blob) => {
                if (blob !== undefined) {
                  downloadBlob(blob, downloadName);
                }
              })
              .catch(() => undefined);
          },
        };

  const versions = React.useMemo(
    () =>
      (llmHistory.history?.versions ?? []).map((version, index) => ({
        id: version.id,
        displayId: version.number,
        timestamp: new Date(version.finishedAt).toLocaleString(),
        tag: index === 0 ? "Latest" : undefined,
        details: versionDetailsFor(version),
      })),
    [llmHistory.history]
  );
  const { status, statusLabel } = mediaBatch.generation;
  const statusIssue = status?.issue;
  const generationStatus =
    statusIssue === undefined
      ? (statusLabel ?? mediaBatch.localStopNotice)
      : null;
  let footerLeading =
    generationStatus === null && mediaBatch.elsewhere?.running === true ? (
      <span className="text-muted-foreground text-xs">
        {RUNNING_ELSEWHERE_LABEL}
      </span>
    ) : generationStatus === null && mediaBatch.connection !== "ok" ? (
      <span className="text-muted-foreground text-xs">
        {mediaBatch.connection === "waiting_for_slot"
          ? "Waiting for a free slot"
          : "Reconnecting…"}
      </span>
    ) : selected !== null && versions.length > 0 ? (
      <VersionPicker
        deleteDisabled={mediaBatch.blocksDeletion}
        deleteDisabledReason="Stop or dismiss the 3D model jobs first."
        disabled={running}
        onChange={(versionId) => {
          if (typeof versionId === "string") {
            llmHistory.selectVersion(versionId).catch(() => undefined);
          }
        }}
        onDelete={(versionId) => {
          if (typeof versionId === "string") {
            llmHistory.deleteVersion(versionId).catch(() => undefined);
          }
        }}
        value={selected.id}
        versions={versions}
      />
    ) : null;
  if (sandbox) {
    footerLeading = (
      <span className="text-muted-foreground text-xs">{DEMO_RUN_DISABLED}</span>
    );
  }

  const naming = useNodeName(id, MODEL3D_KIND, data).titleProps;

  return (
    <Model3dCard
      actionError={mediaBatch.stopError}
      canRun={canRun}
      controlsDisabled={!owner || running}
      cost={cost}
      download={download}
      footerLeading={footerLeading}
      generationIssue={statusIssue}
      generationStatus={generationStatus}
      headerActions={<NodeCloseButton />}
      headerLabel={STATE_LABELS[nodeState]}
      inHandle={config.inHandle}
      inputWired={wires.length > 0}
      lifted={dragging}
      meshyAvailable={operations.some(
        ({ modelRef }) => modelRef === MODEL3D_MODEL_REFS.meshy
      )}
      modelRef={stored.modelRef}
      modelUnavailable={Boolean(unavailable)}
      nodeState={nodeState}
      observers={mediaBatch.observers}
      onAcknowledgeGeneration={mediaBatch.generation.acknowledgeUncertain}
      onModelChange={changeModel}
      onObserverAction={(jobId, action) => {
        const act =
          action === "retryResult"
            ? mediaBatch.retryResult
            : action === "checkAgain"
              ? mediaBatch.checkAgain
              : mediaBatch.dismiss;
        act(jobId).catch(() => undefined);
      }}
      onRun={run}
      onSettingsChange={changeSettings}
      onStop={
        (owner || mediaBatch.generation.mode === "server") &&
        (running || mediaBatch.hasActiveBatch)
          ? () => {
              // Another device's run: a cancel for each of its job ids, and
              // no ledger write (sync spec §10).
              (mediaBatch.elsewhere === null
                ? mediaBatch.stop()
                : mediaBatch.stopElsewhere()
              ).catch(() => undefined);
            }
          : undefined
      }
      onTakeOver={
        mediaBatch.elsewhere?.canTakeOver === true
          ? mediaBatch.takeOver
          : undefined
      }
      outHandle={config.outHandle}
      outputWired={outWired}
      runError={error === statusLabel ? null : error}
      running={running || mediaBatch.hasActiveBatch}
      settings={settings}
      settingsNotices={
        stored.unlistedModel || settingsProblem === null
          ? []
          : [settingsProblem]
      }
      setupProblem={unavailable ?? pictureProblem}
      smallPictureNotice={smallPictureNotice}
      sourceSummary={
        source.kind === "picture"
          ? `${source.image.width}×${source.image.height}`
          : null
      }
      takeOverRunning={mediaBatch.elsewhere?.running === true}
      title={<Node.Title {...naming} />}
      unlistedModel={stored.unlistedModel}
      wiredObject={wiredPrompt?.text ?? null}
    />
  );
}
