import { useStore } from "@nanostores/react";
import {
  type CameraKeyframe,
  DEFAULT_MODEL_FILTERS,
  DEFAULT_MODEL_SORT,
  MODEL_HOST_IDS,
  type ModelFilterState,
  type ModelSortKey,
  parseModelRef,
  resolveOperation,
  runVariantFor,
} from "@splayflo/models";
import {
  isSunoAudioModelRef,
  SUNO_MUSIC_MODEL_REF,
} from "@splayflo/models/contracts/models/kie/sunoAudio";
import { routingPromptLength } from "@splayflo/models/contracts/routing/routingPromptLength";
import type { InputIntent, InputRole } from "@splayflo/models/contracts/types";
import {
  ExpandableTextarea,
  ExpandBlock,
  KeyframeStrip,
  type KeyframeStripItem,
  llmMockEnabled,
  MOTION_SPRING,
  ModelPicker,
  Node,
  Popover,
  PopoverContent,
  PopoverTrigger,
  useMotionReduced,
  VersionPicker,
} from "@splayflo/uikit";
import { ChevronsUpDown } from "@splayflo/uikit/icons";
import { MAX_REQUEST_BODY_BYTES } from "@splayflo/wire";
import type { Node as RFNode } from "@xyflow/react";
import {
  useStore as useFlowStore,
  useNodeConnections,
  useNodesData,
  useReactFlow,
} from "@xyflow/react";
import { AnimatePresence, type MotionProps, motion } from "motion/react";
import * as React from "react";
import { flushSync } from "react-dom";
import { isImageMediaRef } from "@/assets/isImageMediaRef";
import { toMediaRef } from "@/assets/toMediaRef";
import type { MediaRef } from "@/assets/types";
import { useCanvasHistory } from "@/canvasHistory/CanvasHistoryContext";
import { fieldScope, STRUCTURE_SCOPE } from "@/canvasHistory/scopePresets";
import { NodeCloseButton } from "@/editor/components/NodeCloseButton";
import { NodeNameSparkle } from "@/editor/components/NodeNameSparkle/NodeNameSparkle";
import { HISTORY_UNREADABLE_RUN_ERROR } from "@/editor/components/UnreadableHistoryPanel/constants";
import { UnreadableHistoryPanel } from "@/editor/components/UnreadableHistoryPanel/UnreadableHistoryPanel";
import {
  CANVAS_UPDATING,
  type FinishCanvasActivity,
} from "@/editor/createLeavePreparation";
import { useFlowCanvasId } from "@/editor/FlowCanvasContext";
import { useSandboxMode } from "@/editor/FlowInteractionContext";
import {
  useCanvasWriterStatus,
  useFlowLeavePreparation,
} from "@/editor/FlowPersistenceContext";
import { effectiveLlmVersionMedia } from "@/llmHistory/effectiveLlmVersionMedia";
import { llmHistoryKey } from "@/llmHistory/llmHistoryKey";
import type { GenerationDraft } from "@/llmHistory/types";
import { withAcceptedProvenance } from "@/llmHistory/withAcceptedProvenance";
import { readCameraPath } from "@/nodes/cameraPath/readCameraPath";
import { emptyWiredInputsError } from "@/nodes/llm/emptyWiredInputsError/emptyWiredInputsError";
import { formatInputLabel } from "@/nodes/llm/formatInputLabel/formatInputLabel";
import { GenerationStatusRow } from "@/nodes/llm/generation/GenerationStatusRow";
import { freezeTextSubmit } from "@/nodes/llm/inputRouting/freezeTextSubmit";
import { inputRowRoles } from "@/nodes/llm/inputRouting/inputRowRoles";
import { readKeyframeTime } from "@/nodes/llm/inputRouting/readKeyframeTime";
import { resolveSubmissionFiles } from "@/nodes/llm/inputRouting/resolveSubmissionFiles";
import { llmInputRoster } from "@/nodes/llm/llmInputRoster/llmInputRoster";
import { payloadToString } from "@/nodes/llm/payloadToString/payloadToString";
import { readModelRef } from "@/nodes/llm/readModelRef";
import { collectReferenceInputs } from "@/nodes/llm/referenceMentions/collectReferenceInputs";
import {
  kieReferenceName,
  resolveReferencePrompt,
} from "@/nodes/llm/referenceMentions/resolveReferencePrompt";
import { useReferenceInputs } from "@/nodes/llm/referenceMentions/useReferenceInputs";
import { stampMediaPrompt } from "@/nodes/llm/stampMediaPrompt/stampMediaPrompt";
import { wiredText } from "@/nodes/llm/wiredText/wiredText";
import { SequenceClipOutput } from "@/nodes/sequenceClips/SequenceClipOutput";
import { CHAT_SEQUENCE_OUT, PAIR_OUT } from "@/nodes/sequences/constants";
import type { MediaSequenceChild } from "@/nodes/sequences/types";
import { DATATYPE_SOCKETS } from "@/registry/datatypeSockets.constants";
import { useFlowRegistry } from "@/registry/FlowRegistryContext";
import { useFlowStorage } from "@/storage/FlowStorageContext";
import { useLeaseStatus } from "@/storage/useLeaseStatus";
import { endCascade, tryStartCascade } from "@/stores/flowCascade";
import { $flowInputRoutingErrors } from "@/stores/flowInputRoutingErrors";
import {
  $flowLlmBatchProgress,
  clearLlmBatchProgress,
  recordLlmBatchSettle,
  startLlmBatch,
} from "@/stores/flowLlmBatchProgress";
import { $flowLlmCompletions } from "@/stores/flowLlmCompletions";
import { $flowLlmHistories } from "@/stores/flowLlmHistories";
import {
  $flowLlmRunStreams,
  appendLlmRunDelta,
  clearLlmRunBatch,
  finishLlmRun,
  runStreamReasoningFor,
  runStreamTextFor,
  startLlmRunBatch,
} from "@/stores/flowLlmRunStreams";
import type { NodeRunOutcome } from "@/stores/flowNodeRunners";
import { ABORTED_ERROR } from "@/stores/flowNodeRunners";
import {
  $flowRunLifecycles,
  dispatchRunLifecycle,
} from "@/stores/flowRunLifecycles";
import { $flowRuns, clearFlowRun, recordFlowRun } from "@/stores/flowRuns";
import { $flowTextEditorHistories } from "@/stores/flowTextEditorHistories";
import { $modelCatalog, $modelCatalogRefresh } from "@/stores/modelCatalog";
import { cn } from "@/utils/cn";
import { isRecord } from "@/utils/isRecord";
import { moveFaninEdge } from "@/utils/moveFaninEdge/moveFaninEdge";
import { pickRecordKeys } from "@/utils/pickRecordKeys";
import {
  type ResolverEdgeView,
  sameResolverEdges,
} from "@/utils/sameResolverEdges";
import { shallowEqualRecords } from "@/utils/shallowEqualRecords";
import { socketStateForRow } from "@/utils/socketStateForRow";
import { useCascadeRun } from "@/utils/useCascadeRun/useCascadeRun";
import { useNodeName } from "@/utils/useNodeName/useNodeName";
import { useOutputSocket } from "@/utils/useOutputSocket/useOutputSocket";
import { usePublishNodeState } from "@/utils/usePublishNodeState/usePublishNodeState";
import { useRegisterNodeRunner } from "@/utils/useRegisterNodeRunner/useRegisterNodeRunner";
import { useStoreSlice } from "@/utils/useStoreSlice/useStoreSlice";
import { boundImageSources } from "./boundImageSources";
import { buildGenerationDraft } from "./buildGenerationDraft";
import { buildLlmMessages } from "./buildLlmMessages/buildLlmMessages";
import { cameraControlMismatch } from "./cameraControlMismatch";
import { cameraPathNotice } from "./cameraPathNotice";
import { cameraWordsIgnoredNotice } from "./cameraWordsIgnoredNotice";
import { canOfferSamples } from "./canOfferSamples";
import { capabilitiesForModel } from "./capabilitiesForModel";
import { composeMediaPrompt } from "./composeMediaPrompt";
import {
  IMAGE_BATCH_OPEN_ERROR,
  LLM_RUN_CONCURRENCY,
  LLM_RUN_COUNT_MAX,
  LLM_RUN_COUNT_MIN,
  MOCK_MODE_CHANGED,
  RUNNING_ELSEWHERE_LABEL,
  VIDEO_BATCH_OPEN_ERROR,
  VIDEO_JOB_NEEDS_ATTENTION_ERROR,
} from "./constants";
import { deriveStatus } from "./deriveStatus";
import { PromptRecoveryNotice } from "./FlowPromptRecoveryContext";
import { generateNodeModels } from "./generateNodeModels";
import { getLlmHeaderBadge } from "./getLlmHeaderBadge";
import { getLlmNodeState } from "./getLlmNodeState";
import { getMediaNodeState } from "./getMediaNodeState";
import { getVideoJobNodeState } from "./getVideoJobNodeState";
import { hasRunnableLlmContent } from "./hasRunnableLlmContent";
import { imageInputMismatch } from "./imageInputMismatch";
import { buildInputInventory } from "./inputRouting/buildInputInventory";
import { clearNanoBananaBackground } from "./inputRouting/clearNanoBananaBackground";
import { describeVideoInputs } from "./inputRouting/describeVideoInputs";
import { freezeOperationSubmit } from "./inputRouting/freezeOperationSubmit";
import { inventoryImageAlphaKey } from "./inputRouting/inventoryImageAlphaKey";
import { migrateSettingIntent } from "./inputRouting/migrateSettingIntent";
import { readInputIntent } from "./inputRouting/readInputIntent";
import { readInventoryImageAlpha } from "./inputRouting/readInventoryImageAlpha";
import { readInventoryImageFacts } from "./inputRouting/readInventoryImageFacts";
import type { PersistedOperationSubmit } from "./inputRouting/types";
import { updateSettingIntent } from "./inputRouting/updateSettingIntent";
import { withInventoryImageAlpha } from "./inputRouting/withInventoryImageAlpha";
import { applyKeyframeTimes } from "./keyframes/applyKeyframeTimes";
import { clipDurationSeconds } from "./keyframes/clipDurationSeconds";
import { useKeyframeThumbs } from "./keyframes/useKeyframeThumbs";
import { kindModalityMismatch } from "./kindModalityMismatch";
import { LlmAudioTakes } from "./LlmAudioTakes";
import { LlmSettingsSection } from "./LlmSettingsSection";
import { LABELED_ROLE_SUFFIX } from "./labeledReferences/constants";
import { foldSentences } from "./labeledReferences/foldSentences";
import { frameReferencesForRun } from "./labeledReferences/frameReferencesForRun";
import { LabeledSwitch } from "./labeledReferences/LabeledSwitch";
import { labelIssues } from "./labeledReferences/labelIssues";
import { ownNodeName } from "./labeledReferences/ownNodeName";
import { referenceFrameFit } from "./labeledReferences/referenceFrameFit";
import { withFramedReferences } from "./labeledReferences/withFramedReferences";
import { ModelRefreshAction } from "./ModelRefreshAction";
import { modalityForModel } from "./modalityForModel";
import { modelAccessIssue } from "./modelAccessIssue";
import { modelButtonLabel } from "./modelButtonLabel";
import { operationRunSettings } from "./operationRunSettings";
import { pickerRowState } from "./pickerRowState";
import { pickSupportedSettings } from "./pickSupportedSettings";
import { pickSupportedVideoSettings } from "./pickSupportedVideoSettings";
import { readLlmSettings } from "./readLlmSettings";
import { readRunCount } from "./readRunCount";
import { resolveLlmSocketValue } from "./resolveLlmSocketValue/resolveLlmSocketValue";
import { formatGaugeSize } from "./runGauge/formatGaugeSize";
import { gaugeSubmission } from "./runGauge/gaugeSubmission";
import { readRunGauge } from "./runGauge/readRunGauge";
import { runGaugeReason } from "./runGauge/runGaugeReason";
import { runLlmBatch } from "./runLlmBatch";
import { runTextIteration } from "./runTextIteration";
import { SavedLlmNode } from "./SavedLlmNode";
import { GeneratorSequenceRows } from "./sequence/GeneratorSequenceRows";
import {
  prepareSequenceChildren,
  type SequenceRowAction,
} from "./sequence/prepareSequenceChildren";
import {
  type GeneratorSequenceRow,
  hasUserPromptOverride,
  readGeneratorSequence,
} from "./sequence/readGeneratorSequence";
import { withPairFrames } from "./sequence/withPairFrames";
import {
  sunoAudioSettings,
  sunoMusicIssues,
} from "./settings/sunoAudioSettings";
import {
  audioDirectionKey,
  migrateSunoDrafts,
  readAudioDirection,
} from "./sunoDrafts";
import { TakeOverPanel } from "./TakeOverPanel/TakeOverPanel";
import { textSourceKinds } from "./textSourceKinds";
import type {
  LlmImageSettings,
  LlmMediaAdapter,
  LlmModality,
  LlmNodeConfig,
  LlmResolvedInput,
  LlmStreamInput,
  LlmVideoSettings,
  MediaJobModality,
} from "./types";
import { useBatchHandleBounds } from "./useBatchHandleBounds";
import { useLlmHistory } from "./useLlmHistory/useLlmHistory";
import { useLlmRunFooterProps } from "./useLlmRunFooterProps/useLlmRunFooterProps";
import { useMediaJobBatch } from "./useMediaJobBatch/useMediaJobBatch";
import { usePromptBinding } from "./usePromptBinding/usePromptBinding";
import { validateVideoSourceCount } from "./validateVideoSourceCount";
import { versionDetailsFor } from "./versionDetailsFor";
import { videoDescriptorMissing } from "./videoDescriptorMissing";
import { videoVersionOptions } from "./videoVersionOptions";

/** Visual treatment so a readOnly (wired) prompt reads as non-editable —
 *  matches the wired chip's dashed/muted/italic language. */
const WIRED_TEXTAREA_CLASS =
  "border-dashed border-glass-inset-border bg-glass-inset-bg/60 text-muted-foreground italic";

/** Stable identity: a fresh object would defeat the slice's equality check. */
const IDLE_LIFECYCLE = { status: "idle" } as const;

/**
 * A handle id no row renders. `useNodeConnections` runs on every kind, and a
 * missing id would make it return every target connection instead of none.
 */

const NO_MEDIA_ADAPTER: LlmMediaAdapter = {
  jobs: {
    submit: (_jobId, _input) =>
      Promise.resolve({
        ok: false,
        code: "retryable",
        reason: "catalog_unavailable",
        error: "Media is not configured",
      }),
    status: (_jobId) =>
      Promise.resolve({
        ok: false,
        code: "retryable",
        error: "Media is not configured",
      }),
    result: (_jobId) =>
      Promise.resolve({
        ok: false,
        code: "retryable",
        error: "Media is not configured",
      }),
    cancel: (_jobId) =>
      Promise.resolve({
        outcome: "retryable",
        error: "Media is not configured",
      }),
    // No host, so nothing ever rings; a wait ends at once.
    changeMark: (_jobId, _options) => ({ job: 0, opens: 0 }),
    waitForChange: (_jobId, _mark, _options) => Promise.resolve(),
  },
};

export type LlmNodeRuntimeProps = {
  id: string;
  data: RFNode<Record<string, unknown>>["data"];
  dragging?: boolean;
};

type LlmNodeProps = LlmNodeRuntimeProps & {
  config: LlmNodeConfig<Record<string, unknown>>;
};

type ResolvedLlmRunInputs =
  | {
      kind: "contract";
      input: PersistedOperationSubmit;
      generateSeed: boolean;
      maxRequestBytes: number;
      originals?: readonly MediaRef[];
      gen: GenerationDraft;
      children?: readonly MediaSequenceChild[];
    }
  | {
      kind: "text";
      body: LlmStreamInput;
      gen: GenerationDraft;
      frozen?: PersistedOperationSubmit;
    }
  | {
      kind: "image";
      model: string;
      prompt: string;
      sources: readonly MediaRef[];
      settings?: LlmImageSettings;
      gen: GenerationDraft;
    }
  | {
      kind: "video";
      model: string;
      prompt: string;
      source: MediaRef | null;
      sourceCount: number;
      cameraTrajectory?: readonly CameraKeyframe[];
      settings?: LlmVideoSettings;
      gen: GenerationDraft;
    };

type ResolveLlmRunInputsResult =
  | { ok: true; value: ResolvedLlmRunInputs }
  | { ok: false; outcome: { ok: false; error: string } };
type SequenceRunner = (action?: SequenceRowAction) => Promise<NodeRunOutcome>;

const isModelInput = (input: LlmResolvedInput) =>
  input.datatype !== "prompt-sequence" && input.datatype !== "frame-pairs";

const text = (value: unknown): string =>
  typeof value === "string" ? value : "";

function LlmNodeComponent({ id, data, dragging, config }: LlmNodeProps) {
  const preparation = useFlowLeavePreparation();
  const { handles } = config;
  const reactFlow = useReactFlow();
  const history = useCanvasHistory();
  const { handleDatatypes } = useFlowRegistry();
  const outSocket = useOutputSocket(handles.out, data);
  const catalog = useStore($modelCatalog);
  const pickerModels = React.useMemo(
    () => generateNodeModels(catalog.models),
    [catalog.models]
  );
  const pickerHosts = React.useMemo(
    () =>
      config.modality === "image"
        ? [
            ...new Set([
              ...catalog.hosts,
              ...pickerModels
                .filter((entry) => entry.outputModality === "image")
                .map((entry) => entry.host),
            ]),
          ]
        : catalog.hosts,
    [catalog.hosts, config.modality, pickerModels]
  );
  // One storage per app, so this function keeps its identity.
  const { get: getMedia, put: putMedia } = useFlowStorage().media;

  const canvasId = useFlowCanvasId();
  const sandbox = useSandboxMode();
  const llmHistory = useLlmHistory({
    canvasId,
    nodeId: id,
    modality: config.modality,
    audioTakeChoices: data.audioTakeChoices,
    notify: config.notify,
    onProjectMedia: config.media
      ? (media) => reactFlow.updateNodeData(id, { media })
      : undefined,
  });
  const {
    appendCompletion,
    isHydrated: isHistoryHydrated,
    isSelecting: isHistorySelecting,
    selectNewestVersion,
  } = llmHistory;

  const model = readModelRef(data);
  const hasLoadedCatalog =
    !(catalog.isLoading || catalog.isStale) && catalog.models.length > 0;
  const systemPrompt = text(data.systemPrompt);
  const userPrompt = text(data.userPrompt);
  const naming = useNodeName(id, config.kind, data);
  const titleNaming = naming.titleProps;
  const helpText = text(data.helpText);
  const runCount = readRunCount(data.runCount);
  const [modelFilters, setModelFilters] = React.useState<ModelFilterState>(
    DEFAULT_MODEL_FILTERS
  );
  const [modelSort, setModelSort] =
    React.useState<ModelSortKey>(DEFAULT_MODEL_SORT);
  const [isModelPickerOpen, setIsModelPickerOpen] = React.useState(false);

  const canvasWriterStatus = useCanvasWriterStatus();
  const inputConnections = useNodeConnections({
    handleType: "target",
    handleId: handles.input,
  });
  const systemConnections = useNodeConnections({
    handleType: "target",
    handleId: handles.system,
  });
  const userConnections = useNodeConnections({
    handleType: "target",
    handleId: handles.user,
  });
  const modelConnections = useNodeConnections({
    handleType: "target",
    handleId: handles.model,
  });
  const sequenceSource = config.sequence
    ? config.modality === "video"
      ? PAIR_OUT
      : CHAT_SEQUENCE_OUT
    : undefined;
  const inputWiredCount = inputConnections.length;
  const systemWiredCount = systemConnections.length;
  const userWiredCount = userConnections.length;
  const modelWiredCount = modelConnections.length;
  const outWiredCount = useNodeConnections({
    handleType: "source",
    handleId: handles.out,
  }).length;

  // Wired-prompt previews must recompute when an upstream node's output
  // changes (e.g. a Text Editor version switch), not only when this node's own
  // edges or run stores change. useReactFlow().getNodes() is a non-reactive
  // snapshot, so subscribe to the wired sources' data via useNodesData to
  // re-render on upstream data changes.
  const wiredSourceIds = React.useMemo(() => {
    const ids = new Set<string>();
    for (const connection of [
      ...inputConnections,
      ...systemConnections,
      ...userConnections,
      ...modelConnections,
    ]) {
      ids.add(connection.source);
    }
    return [...ids];
  }, [inputConnections, systemConnections, userConnections, modelConnections]);
  const wiredSourcesData = useNodesData(wiredSourceIds);

  // Every store below is a whole-record atom keyed by node id, so reading it
  // whole would re-render this node on any other node's update — during a
  // streamed run, once per token of every node on the canvas.
  //
  // These four feed socket resolution only, and `resolveLlmSocketValue` reads
  // *upstream* entries: this node's own id is deliberately absent. Including it
  // put the streaming completion — which grows once per token — into the slice,
  // and re-rendered the whole node subtree per token to display nothing: the
  // streamed text is rendered by the downstream viewer, never here.
  const historyKeys = React.useMemo(
    () => wiredSourceIds.map((nodeId) => llmHistoryKey(canvasId, nodeId)),
    [canvasId, wiredSourceIds]
  );
  const runs = useStoreSlice(
    $flowRuns,
    (all) => pickRecordKeys(all, wiredSourceIds),
    shallowEqualRecords
  );
  const completions = useStoreSlice(
    $flowLlmCompletions,
    (all) => pickRecordKeys(all, wiredSourceIds),
    shallowEqualRecords
  );
  // What this node actually needs from its own completion is one boolean, so
  // select the boolean. Selecting the record entry would track the text.
  const hasOutput = useStoreSlice($flowLlmCompletions, (all) => {
    const own = all[id];
    return own !== undefined && own.error === null && own.text.length > 0;
  });
  const llmHistories = useStoreSlice(
    $flowLlmHistories,
    (all) => pickRecordKeys(all, historyKeys),
    shallowEqualRecords
  );
  const textEditorHistories = useStoreSlice(
    $flowTextEditorHistories,
    (all) => pickRecordKeys(all, historyKeys),
    shallowEqualRecords
  );

  const lifecycle = useStoreSlice(
    $flowRunLifecycles,
    (all) => all[id] ?? IDLE_LIFECYCLE
  );
  const isBatching = useStoreSlice(
    $flowLlmBatchProgress,
    (all) => all[id] !== undefined
  );
  // The run lifecycle returns to `idle` after every iteration, so on its own it
  // would flash COMPLETE and re-enable the VersionPicker between iterations.
  const isLocallyRunning = lifecycle.status === "running" || isBatching;
  const llmError = lifecycle.status === "error" ? lifecycle.error : null;

  // One controller per in-flight run. Stop aborts all of them; a single ref
  // could only ever abort whichever run wrote to it last.
  const runControllersRef = React.useRef(new Set<AbortController>());

  React.useEffect(
    () => () => {
      for (const controller of runControllersRef.current) {
        controller.abort();
      }
      runControllersRef.current.clear();
    },
    []
  );

  const resolveSocket = React.useCallback(
    (
      socketId: string,
      nodes: readonly {
        id: string;
        type?: string;
        data: Record<string, unknown>;
      }[],
      edges: readonly {
        id: string;
        source: string;
        sourceHandle?: string | null;
        target: string;
        targetHandle?: string | null;
      }[],
      runsNow: typeof runs,
      completionsNow: typeof completions
    ) =>
      resolveLlmSocketValue({
        socketId,
        inputHandleId: handles.input,
        llmNodeId: id,
        // `type` carries through so a source is labelled by its kind title.
        nodes: nodes.map((node) => ({
          id: node.id,
          type: node.type,
          data: node.data,
        })),
        edges,
        runs: runsNow,
        completions: completionsNow,
        handleDatatypes,
        ...(config.resolveDatatype === undefined
          ? {}
          : { resolveDatatype: config.resolveDatatype }),
        resolveSourcePayload: config.resolveSourcePayload,
        ...(config.fansOutSource === undefined
          ? {}
          : { fansOutSource: config.fansOutSource }),
        ...(config.resolveSourceCollection === undefined
          ? {}
          : {
              resolveSourceCollection: config.resolveSourceCollection,
              histories: { llm: llmHistories, textEditor: textEditorHistories },
              canvasId,
            }),
      }),
    [
      canvasId,
      config.fansOutSource,
      config.resolveDatatype,
      config.resolveSourceCollection,
      config.resolveSourcePayload,
      handleDatatypes,
      handles.input,
      id,
      llmHistories,
      textEditorHistories,
    ]
  );

  const systemDriven = systemWiredCount > 0;
  const userDriven = userWiredCount > 0;
  // In Muse a typed prompt is Yjs text: the field edits it, the canvas
  // derives the string, and Cmd+Z inside it undoes only its own typing.
  const systemBinding = usePromptBinding(id, "systemPrompt", !systemDriven);
  const contextPromptElement = React.useRef<HTMLElement | null>(null);
  const userPromptElement = React.useRef<HTMLElement | null>(null);
  const focusContextPrompt = React.useCallback(() => {
    if (contextPromptElement.current?.isConnected) {
      contextPromptElement.current.focus({ preventScroll: true });
    }
  }, []);
  const focusUserPrompt = React.useCallback(() => {
    if (userPromptElement.current?.isConnected) {
      userPromptElement.current.focus({ preventScroll: true });
    }
  }, []);
  const modelDriven = modelWiredCount > 0;

  // Reactive node/edge views (recompute on upstream data changes) feeding the
  // live wired-prompt previews below — unlike the non-reactive snapshot
  // reactFlow.getNodes()/getEdges() used inside handleRun at click time.
  const liveNodes = React.useMemo(
    () =>
      wiredSourcesData.map((node) => ({
        id: node.id,
        type: node.type,
        data: node.data,
      })),
    [wiredSourcesData]
  );
  // The rank a wire shows is its position in the edges array, so the live view
  // must be the edges array — not a concat of `useNodeConnections` results,
  // whose order is `connectionLookup` Map order and carries no edge id.
  // Filtered to this node and compared element-wise so the node does not
  // re-render on unrelated canvas edge churn.
  const liveEdges = useFlowStore(
    (store) =>
      store.edges
        .filter((edge) => edge.target === id)
        .map(
          (edge): ResolverEdgeView => ({
            id: edge.id,
            source: edge.source,
            sourceHandle: edge.sourceHandle ?? null,
            target: edge.target,
            targetHandle: edge.targetHandle ?? null,
            data: edge.data,
          })
        ),
    sameResolverEdges
  );

  const resolvedSystemPrompt = React.useMemo(() => {
    if (!systemDriven) {
      return null;
    }
    const value = resolveSocket(
      handles.system,
      liveNodes,
      liveEdges,
      runs,
      completions
    );
    return value && !Array.isArray(value) ? payloadToString(value.payload) : "";
  }, [
    liveEdges,
    liveNodes,
    completions,
    handles.system,
    resolveSocket,
    runs,
    systemDriven,
  ]);

  const resolvedUserPrompt = React.useMemo(() => {
    if (!userDriven) {
      return null;
    }
    const value = resolveSocket(
      handles.user,
      liveNodes,
      liveEdges,
      runs,
      completions
    );
    return value && !Array.isArray(value) ? payloadToString(value.payload) : "";
  }, [
    liveEdges,
    liveNodes,
    completions,
    handles.user,
    resolveSocket,
    runs,
    userDriven,
  ]);
  const connectedSequence = React.useMemo(
    () =>
      readGeneratorSequence(
        handles.input,
        sequenceSource,
        id,
        liveNodes,
        liveEdges,
        data.sequencePairPrompts
      ),
    [
      handles.input,
      sequenceSource,
      id,
      liveNodes,
      liveEdges,
      data.sequencePairPrompts,
    ]
  );
  const promptOverride =
    connectedSequence?.kind === "prompt" &&
    hasUserPromptOverride(userPrompt, userDriven);
  const sequence = promptOverride ? undefined : connectedSequence;
  const previewRow = sequence?.rows[0];

  const resolvedModel = React.useMemo(() => {
    if (!modelDriven) {
      return null;
    }
    const value = resolveSocket(
      handles.model,
      liveNodes,
      liveEdges,
      runs,
      completions
    );
    return value && !Array.isArray(value)
      ? payloadToString(value.payload) || null
      : null;
  }, [
    liveEdges,
    liveNodes,
    completions,
    handles.model,
    modelDriven,
    resolveSocket,
    runs,
  ]);

  const allInputValues = React.useMemo(() => {
    const value = resolveSocket(
      handles.input,
      liveNodes,
      liveEdges,
      runs,
      completions
    );
    return Array.isArray(value) ? value : [];
  }, [completions, handles.input, liveEdges, liveNodes, resolveSocket, runs]);
  const mediaInput = React.useMemo(
    () => allInputValues.filter(isModelInput),
    [allInputValues]
  );
  const cameraInput = mediaInput.find(
    (input) =>
      input.datatype === "cameraPath" &&
      readInputIntent(liveEdges.find((edge) => edge.id === input.edgeId)?.data)
        .kind !== "excluded"
  );
  const cameraWired = config.modality === "video" && cameraInput !== undefined;
  const cameraPath = cameraInput
    ? readCameraPath(cameraInput.payload)
    : undefined;

  const effectiveModel = modelDriven ? (resolvedModel ?? "") : model;
  const isSuno =
    config.modality === "audio" && isSunoAudioModelRef(effectiveModel);
  const isSunoMusic = isSuno && effectiveModel === SUNO_MUSIC_MODEL_REF;
  const directionKey =
    config.modality === "audio"
      ? audioDirectionKey(effectiveModel)
      : "userPrompt";
  const userBinding = usePromptBinding(
    id,
    "userPrompt",
    !userDriven && directionKey === "userPrompt"
  );
  const directionLabel = isSunoMusic
    ? "Style"
    : isSuno
      ? "Description"
      : "User";
  const operationProjection = catalog.models.find(
    (entry) => entry.id === effectiveModel
  )?.operationProjection;
  const sunoAvailable =
    !isSuno ||
    catalog.models.some(
      (entry) =>
        entry.id === effectiveModel &&
        entry.operationSummaries?.some(
          ({ availability }) => availability.state === "available"
        )
    );
  const usesImageResolutionKey =
    config.modality === "image" &&
    operationProjection?.operations.some((operation) =>
      Object.hasOwn(operation.settings, "resolution")
    ) === true;
  // Rebuilt from raw node data, so memoize: an unstable `settings` object
  // reaches `resolveRunInputs` and `runIteration`, and through them the
  // registered runner, which would then re-register on every render.
  const settings = React.useMemo(
    () =>
      readLlmSettings(
        data.settings,
        usesImageResolutionKey,
        data.sunoMusicSettings,
        data.sunoSoundsSettings
      ),
    [
      data.settings,
      data.sunoMusicSettings,
      data.sunoSoundsSettings,
      usesImageResolutionKey,
    ]
  );
  const settingIntent = React.useMemo(
    () => migrateSettingIntent(data.settings, data.settingIntent),
    [data.settings, data.settingIntent]
  );
  const imageSettingValues:
    | Readonly<Record<string, string | number | boolean | undefined>>
    | undefined = settings.image;
  const modelCatalogError =
    hasLoadedCatalog &&
    !catalog.models.some((entry) => entry.id === effectiveModel)
      ? `Model "${effectiveModel}" is not available in the loaded catalog.`
      : null;
  const emitted = modalityForModel(effectiveModel, catalog.models);
  const kindMismatch = modelCatalogError
    ? null
    : kindModalityMismatch({ emitted, expected: config.modality });
  const selectionError = sunoAvailable
    ? (modelCatalogError ?? kindMismatch)
    : "Suno needs an available operation and a compatible generation session.";
  const modality: LlmModality = config.modality;
  const isKie = parseModelRef(effectiveModel)?.host === MODEL_HOST_IDS.kie;
  const isKieImage = modality === "image" && isKie;
  const setSettingsOpen = (open: boolean) =>
    reactFlow.updateNodeData(id, { settingsOpen: open });

  const sharedUserPrompt = userDriven
    ? (resolvedUserPrompt ?? "")
    : config.modality === "audio"
      ? readAudioDirection(data, effectiveModel)
      : userPrompt;
  const effectiveUserPrompt = previewRow?.prompt ?? sharedUserPrompt;
  const textSettingValues: Record<string, string | number | undefined> =
    settings.text ?? {};
  const writerStatus = canvasWriterStatus;
  React.useEffect(() => {
    if (modality !== "audio" || writerStatus !== "owner") {
      return;
    }
    const latest = reactFlow.getNode(id)?.data;
    if (latest) {
      const patch = migrateSunoDrafts(latest);
      if (Object.keys(patch).length > 0) {
        reactFlow.updateNodeData(id, patch);
      }
    }
  }, [data, writerStatus, id, modality, reactFlow]);
  const videoSettingValues: Readonly<
    Record<string, string | number | boolean | undefined>
  > = settings.video ?? {};
  const keyframesOperationId =
    operationProjection?.selectionPolicy.outputs.find(
      (output) => output.modality === modality
    )?.keyframesOperationId;
  const baseInventory = React.useMemo(
    () =>
      withPairFrames(
        buildInputInventory(
          mediaInput,
          liveEdges,
          true,
          Boolean(keyframesOperationId)
        ),
        previewRow?.kind === "pair" ? previewRow : undefined
      ),
    [mediaInput, liveEdges, keyframesOperationId, previewRow]
  );
  // Each picture's alpha, read from its file. Read again only when the
  // pictures change: a keyframe time write rebuilds the inventory on every
  // pointer move of a drag, and must not load every picture each time.
  const imageAlphaKey = inventoryImageAlphaKey(baseInventory);
  const baseInventoryRef = React.useRef(baseInventory);
  baseInventoryRef.current = baseInventory;
  const [checkedAlpha, setCheckedAlpha] = React.useState<{
    key: string;
    alpha: ReadonlyMap<string, boolean>;
  }>();
  React.useEffect(() => {
    let active = true;
    if (!operationProjection) {
      return;
    }
    readInventoryImageAlpha(
      baseInventoryRef.current,
      async (ref) => (await getMedia(ref.assetId)) ?? null
    ).then((alpha) => {
      if (active) {
        setCheckedAlpha({ key: imageAlphaKey, alpha });
      }
    });
    return () => {
      active = false;
    };
  }, [imageAlphaKey, getMedia, operationProjection]);
  const contractInventory = React.useMemo(
    () =>
      checkedAlpha?.key === imageAlphaKey
        ? withInventoryImageAlpha(baseInventory, checkedAlpha.alpha)
        : baseInventory,
    [baseInventory, checkedAlpha, imageAlphaKey]
  );
  const planForPrompt = (user: string) =>
    operationProjection
      ? resolveOperation(
          {
            lookupApprovedModel: (ref) =>
              ref === operationProjection.modelRef
                ? operationProjection
                : undefined,
          },
          {
            modelRef: effectiveModel,
            outputModality: modality,
            connections: contractInventory.connections,
            user,
            context: systemDriven ? (resolvedSystemPrompt ?? "") : systemPrompt,
            settings: isSuno
              ? sunoAudioSettings(effectiveModel, settings)
              : (settingIntent.explicitKeys[modality] ?? []).map((key) => ({
                  key,
                  value:
                    modality === "text"
                      ? (textSettingValues[key] ?? "")
                      : modality === "audio"
                        ? (settings.audio?.[
                            key === "duration"
                              ? "duration"
                              : key === "loop"
                                ? "loop"
                                : "promptInfluence"
                          ] ?? "")
                        : modality === "video"
                          ? (videoSettingValues[key] ?? "")
                          : (imageSettingValues?.[key] ?? ""),
                  origin: "explicit",
                })),
          }
        )
      : undefined;
  const draftPlan = planForPrompt(effectiveUserPrompt);
  const liveOperation = operationProjection?.operations.find(
    (item) => item.operationId === draftPlan?.operationId
  );
  // An unsupported input can leave this model with no routable operation.
  // Its valid references still belong in the picker while that input is repaired.
  const displayedOperation =
    liveOperation ??
    (operationProjection?.operations.length === 1
      ? operationProjection.operations[0]
      : undefined);
  const videoSelection = operationProjection?.selectionPolicy.outputs.find(
    (output) => output.modality === "video"
  );
  const selectsImageVariant = Boolean(
    videoSelection?.referenceOperationId ||
      videoSelection?.transitionOperationId
  );
  const namedImageReferences =
    modality === "video" &&
    displayedOperation?.strategy.id === "reference-images";
  const referenceMode =
    displayedOperation?.strategy.id === "reference-video" ||
    namedImageReferences;
  const referenceInputs = useReferenceInputs({
    enabled: referenceMode,
    imagesOnly: namedImageReferences,
    nodeId: id,
    handleId: handles.input,
    inputs: mediaInput,
    edges: liveEdges,
    inventory: contractInventory,
    fansOutSource: config.fansOutSource,
  });
  const { missingName } = referenceInputs;
  const resolvedPrompt =
    userDriven || modality !== "video"
      ? { text: effectiveUserPrompt }
      : resolveReferencePrompt(
          effectiveUserPrompt,
          referenceInputs.options,
          draftPlan?.assignments ?? [],
          missingName,
          namedImageReferences,
          isKie ? kieReferenceName : undefined
        );
  const missingReference = resolvedPrompt.missing;
  // Once detached, this source no longer updates the node through its wired subscriptions.
  // Keep the repair action in sync if the source is deleted or restored.
  useNodesData(missingReference ? [missingReference.sourceId] : []);
  const contractPlan =
    resolvedPrompt.text === effectiveUserPrompt
      ? draftPlan
      : planForPrompt(resolvedPrompt.text);
  const accessIssue = modelAccessIssue(
    catalog,
    config.modality,
    effectiveModel,
    contractPlan?.operationId
  );
  const blockingError = accessIssue ?? selectionError;
  const samplesOnly = canOfferSamples(catalog.access, config.modality);
  const missingInputs: string[] = [];
  const musicIssues =
    isSunoMusic && displayedOperation
      ? sunoMusicIssues(settings, displayedOperation)
      : [];
  const contractErrors = musicIssues.map((issue) => issue.message);
  for (const issue of contractPlan?.state === "blocked"
    ? contractPlan.issues
    : []) {
    if (issue.code === "input_missing" && issue.inputKeys.length === 0) {
      missingInputs.push(
        isSuno
          ? `Enter ${directionLabel} or connect text direction.`
          : issue.message
      );
    } else {
      contractErrors.push(issue.message);
    }
  }
  // With a populated prompt row, a missing input belongs to every image row.
  const missingSharedImageInput =
    previewRow?.kind === "prompt" &&
    previewRow.prompt.trim() !== "" &&
    missingInputs.length > 0;
  const canResetKieImageSettings =
    isKieImage &&
    contractPlan?.state === "blocked" &&
    contractPlan.issues.some(
      (issue) =>
        issue.code === "setting_unsupported" || issue.code === "setting_invalid"
    );
  const plannedRoles = React.useMemo(
    () =>
      contractPlan?.pendingRoles?.length
        ? [...contractPlan.assignments, ...contractPlan.pendingRoles]
        : contractPlan?.assignments,
    [contractPlan]
  );
  // The run gauge: on a model with a keyframes operation, while a picture is
  // wired, how full the run would be if sent now. Its size is the one Run
  // checks, from the submission Run would freeze (nothing is saved); a
  // picture still to come is counted and not sized.
  // The gauge counts routed pictures, including ordered keyframes within a wire.
  const gaugePictures = contractInventory.connections.filter(
    (row) =>
      row.intent.kind !== "excluded" &&
      row.datatype === "image" &&
      row.shape === "scalar"
  );
  const gaugeMaxPictures = operationProjection?.operations.find(
    (operation) => operation.operationId === keyframesOperationId
  )?.inputs.keyframes?.maxCount;
  const gaugeMaxBytes = operationProjection?.operations.find(
    (operation) => operation.operationId === contractPlan?.operationId
  )?.constraints.request.maxBytes;
  const gaugeModality =
    config.modality === "image" || config.modality === "video"
      ? config.modality
      : undefined;
  const showsRunGauge =
    keyframesOperationId !== undefined &&
    gaugePictures.length > 0 &&
    gaugeModality !== undefined;
  const gaugeSubmit =
    showsRunGauge && contractPlan !== undefined
      ? gaugeSubmission(contractPlan, contractInventory, llmMockEnabled(), {
          outputModality: gaugeModality,
          user: effectiveUserPrompt,
          context: systemDriven ? (resolvedSystemPrompt ?? "") : systemPrompt,
        })
      : undefined;
  const runGauge =
    showsRunGauge &&
    gaugeMaxPictures?.kind === "known" &&
    gaugeMaxBytes?.kind === "known"
      ? readRunGauge({
          manifest: gaugeSubmit?.manifest ?? {},
          fileSizes: gaugeSubmit?.assets.map((asset) => asset.ref.size) ?? [],
          maxBytes: gaugeMaxBytes.value,
          pictures: gaugePictures.length,
          maxPictures: gaugeMaxPictures.value,
          pending: gaugePictures.filter(
            (row) => row.materialization === "pending"
          ).length,
        })
      : null;
  const runGaugeOver =
    runGauge !== null && (runGauge.overSize || runGauge.overPictures);
  const runGaugeWhy = runGauge === null ? undefined : runGaugeReason(runGauge);
  // The Labeled switch: offered when the app draws frames and a picture is
  // routed to References. Hidden, its saved value changes nothing.
  const labeledConfig = config.labeledReferences;
  // The plan is rebuilt on every render; key the References on their wires
  // and values so the label checks and the popover's frames are not redone.
  const referenceKeys =
    contractPlan?.assignments
      .filter((assignment) => assignment.role === "references")
      .map(
        (assignment) => `${assignment.valueKey}\t${assignment.connectionKey}`
      )
      .join("\n") ?? "";
  const referenceAssignments = React.useMemo(
    () =>
      referenceKeys === ""
        ? []
        : referenceKeys.split("\n").map((line) => {
            const [valueKey = "", connectionKey = ""] = line.split("\t");
            return { valueKey, connectionKey };
          }),
    [referenceKeys]
  );
  const offersLabeled =
    labeledConfig !== undefined &&
    config.modality === "image" &&
    referenceAssignments.length > 0;
  const labeledOn = offersLabeled && data.labeledReferences === true;
  // Frames are drawn within the model's reference size cap, if it has one.
  const labeledOperationId = contractPlan?.operationId;
  const labeledFit = React.useMemo(
    () =>
      referenceFrameFit(
        operationProjection?.operations.find(
          (operation) => operation.operationId === labeledOperationId
        )?.constraints.references
      ),
    [labeledOperationId, operationProjection]
  );
  const labelIssueMap = React.useMemo((): ReadonlyMap<string, string> => {
    if (!(labeledOn && labeledConfig)) {
      return new Map();
    }
    const rows = referenceAssignments.flatMap((assignment) => {
      const picture = contractInventory.images.get(assignment.valueKey);
      if (picture?.kind !== "image") {
        return [];
      }
      const sourceId = liveEdges.find(
        (edge) => edge.id === assignment.connectionKey
      )?.source;
      return [
        {
          edgeId: assignment.connectionKey,
          name: ownNodeName(liveNodes.find((node) => node.id === sourceId)),
          picture: { width: picture.width, height: picture.height },
        },
      ];
    });
    return labelIssues(rows, labeledConfig, labeledFit);
  }, [
    contractInventory.images,
    labeledConfig,
    labeledFit,
    labeledOn,
    liveEdges,
    liveNodes,
    referenceAssignments,
  ]);
  const routingErrorSignature = JSON.stringify([
    ...new Set([
      ...(contractPlan?.state === "blocked"
        ? contractInventory.connections
            .filter((row) =>
              contractPlan.issues.some(
                (issue) =>
                  issue.inputKeys.includes(row.inputKey) ||
                  issue.inputKeys.some((key) =>
                    key.startsWith(`${row.inputKey}:`)
                  )
              )
            )
            .map((row) => row.inputKey)
        : []),
      ...labelIssueMap.keys(),
    ]),
  ]);
  React.useEffect(() => {
    const edgeIds: unknown = JSON.parse(routingErrorSignature);
    if (
      !(
        Array.isArray(edgeIds) &&
        edgeIds.every((value): value is string => typeof value === "string")
      )
    ) {
      return;
    }
    $flowInputRoutingErrors.set({
      ...$flowInputRoutingErrors.get(),
      [id]: edgeIds,
    });
    return () => {
      const current = { ...$flowInputRoutingErrors.get() };
      Reflect.deleteProperty(current, id);
      $flowInputRoutingErrors.set(current);
    };
  }, [id, routingErrorSignature]);
  const setInputIntent = React.useCallback(
    (edgeId: string, intent: InputIntent) => {
      history.record(
        "Change input role",
        () =>
          reactFlow.setEdges((edges) =>
            edges.map((edge) =>
              edge.id === edgeId
                ? {
                    ...edge,
                    data: {
                      ...edge.data,
                      llmInputIntent: { version: 1, intent },
                    },
                  }
                : edge
            )
          ),
        { scope: STRUCTURE_SCOPE }
      );
    },
    [history, reactFlow]
  );
  // Keyframe times: on the keyframes operation, each included picture's
  // moment in the clip, shown and typed in seconds of the clip's Duration.
  const keyframeClipSeconds =
    liveOperation?.strategy.id === "keyframes"
      ? clipDurationSeconds(liveOperation, videoSettingValues)
      : undefined;
  // Writes one wire's time, a share of the clip, with every other included
  // picture's current time (saved or worked out) in the same step, so the
  // first edit saves the worked-out times and nothing moves later. Typing and
  // a drag pass their own coalesce key, and end with `breakCoalescing`.
  const writeKeyframeTime = React.useCallback(
    (edgeId: string, time: number, coalesceKey: string) => {
      const times = new Map<string, number>();
      for (const connection of contractInventory.connections) {
        if (connection.time !== undefined) {
          times.set(connection.inputKey, connection.time);
        }
      }
      times.set(edgeId, time);
      history.record(
        "Change keyframe time",
        () => reactFlow.setEdges((edges) => applyKeyframeTimes(edges, times)),
        { scope: STRUCTURE_SCOPE, coalesceKey }
      );
    },
    [contractInventory.connections, history, reactFlow]
  );
  const inputRoster = React.useMemo(
    () =>
      llmInputRoster(allInputValues).map((row) => {
        if (
          row.datatype === "prompt-sequence" ||
          row.datatype === "frame-pairs"
        ) {
          return {
            ...row,
            resolvedRole:
              row.datatype === "prompt-sequence"
                ? "Prompt sequence"
                : "Frame pairs",
          };
        }
        const edgeData = liveEdges.find((edge) => edge.id === row.edgeId)?.data;
        const intent = readInputIntent(edgeData);
        const roles = inputRowRoles(
          row.datatype,
          displayedOperation,
          operationProjection
        );
        const labels: Record<InputRole, string> = {
          sourceVideo: "Source video",
          sourceImage: "Source image",
          references:
            referenceMode || selectsImageVariant
              ? "Reference image"
              : "References",
          referenceVideos: "Reference video",
          firstFrame: "First frame",
          lastFrame: "Last frame",
          cameraPath: "Camera",
          messageImages: "Message image",
          keyframes: "Keyframe",
          prompt: "Task text",
          context: "Context",
        };
        const isRowKey = (key: string) =>
          key === row.edgeId || key.startsWith(`${row.edgeId}:pick:`);
        const assigned = plannedRoles
          ?.filter((item) => isRowKey(item.connectionKey))
          .map((item) => labels[item.role]);
        const connections = contractInventory.connections.filter((item) =>
          isRowKey(item.inputKey)
        );
        const connection = connections[0];
        const count = connections.reduce(
          (total, item) => total + item.values.length,
          0
        );
        const share =
          connection?.inputKey === row.edgeId ? connection.time : undefined;
        // On keyframes every automatic picture on its own wire is a
        // keyframe, its source run or not: a pending row gets no assignment
        // until its picture arrives, and would read Automatic.
        const keyframeRow =
          liveOperation?.strategy.id === "keyframes" &&
          intent.kind === "automatic" &&
          connection?.datatype === "image" &&
          connection.shape === "scalar";
        const issue =
          (contractPlan?.state === "blocked"
            ? contractPlan.issues.find(
                (item) =>
                  item.inputKeys.includes(row.edgeId) ||
                  item.inputKeys.some((key) => key.startsWith(`${row.edgeId}:`))
              )?.message
            : undefined) ?? labelIssueMap.get(row.edgeId);
        const labeledSuffix =
          labeledOn &&
          referenceAssignments.some(
            (assignment) => assignment.connectionKey === row.edgeId
          )
            ? LABELED_ROLE_SUFFIX
            : "";
        return {
          edgeId: row.edgeId,
          index: row.index,
          label: row.label,
          ...(row.labelSuffix === undefined
            ? {}
            : { labelSuffix: row.labelSuffix }),
          datatype: row.datatype,
          ...(selectsImageVariant
            ? {}
            : referenceInputs.rowMedia.get(row.edgeId)),
          ...(contractPlan
            ? {
                resolvedRole:
                  intent.kind === "excluded"
                    ? "Excluded"
                    : intent.kind === "explicit"
                      ? `${labels[intent.role]}${roles.includes(intent.role) ? labeledSuffix : " (unsupported)"}`
                      : assigned?.length
                        ? `${[...new Set(assigned)].join(" + ")}${labeledSuffix}`
                        : keyframeRow
                          ? labels.keyframes
                          : referenceMode && row.datatype === "image"
                            ? labels.references
                            : referenceMode &&
                                !namedImageReferences &&
                                row.datatype === "video"
                              ? labels.referenceVideos
                              : connection?.materialization === "pending" &&
                                  row.datatype === "video" &&
                                  roles.includes("sourceVideo")
                                ? labels.sourceVideo
                                : "Automatic",
                resolvedCount: count,
                pinned: intent.kind === "explicit",
                issue,
                roleMenu: [
                  {
                    label: "Automatic",
                    selected: intent.kind === "automatic",
                    onSelect: () =>
                      setInputIntent(row.edgeId, { kind: "automatic" }),
                  },
                  ...roles.map((role) => ({
                    label: labels[role],
                    selected:
                      intent.kind === "explicit" && intent.role === role,
                    onSelect: () =>
                      setInputIntent(row.edgeId, { kind: "explicit", role }),
                  })),
                  {
                    label: "Exclude",
                    selected: intent.kind === "excluded",
                    onSelect: () =>
                      setInputIntent(row.edgeId, { kind: "excluded" }),
                  },
                ],
              }
            : {}),
          ...(keyframeClipSeconds === undefined || share === undefined
            ? {}
            : {
                time: {
                  seconds: share * keyframeClipSeconds,
                  workedOut: readKeyframeTime(edgeData) === undefined,
                  maxSeconds: keyframeClipSeconds,
                  onChange: (seconds: number) =>
                    writeKeyframeTime(
                      row.edgeId,
                      seconds / keyframeClipSeconds,
                      `${id}:keyframe-time:${row.edgeId}`
                    ),
                  onCommit: () => history.breakCoalescing(),
                },
              }),
        };
      }),
    [
      allInputValues,
      liveEdges,
      contractPlan,
      contractInventory.connections,
      plannedRoles,
      history,
      id,
      keyframeClipSeconds,
      labelIssueMap,
      labeledOn,
      liveOperation,
      namedImageReferences,
      operationProjection,
      referenceAssignments,
      displayedOperation,
      referenceMode,
      selectsImageVariant,
      referenceInputs.rowMedia,
      setInputIntent,
      writeKeyframeTime,
    ]
  );
  // The keyframe strip under the gauge: each included picture at its moment,
  // as a small thumbnail; it pops out into a timeline where a drag retimes a
  // picture. One drag is one undo step. The items stay in row order: the
  // timeline's sliders must not move in the DOM while one has focus.
  const keyframePictures =
    keyframeClipSeconds === undefined
      ? []
      : contractInventory.connections.filter(
          (connection) =>
            connection.datatype === "image" &&
            connection.shape === "scalar" &&
            connection.intent.kind !== "excluded" &&
            connection.time !== undefined
        );
  const keyframeAssetIds = keyframePictures.map(
    (connection) =>
      contractInventory.images.get(connection.values[0]?.valueKey ?? "")
        ?.assetId
  );
  const keyframeThumbs = useKeyframeThumbs(keyframeAssetIds);
  const keyframeStripItems: KeyframeStripItem[] = keyframePictures.map(
    (connection, index) => {
      const row = inputRoster.find(
        (item) => item.edgeId === connection.inputKey
      );
      const assetId = keyframeAssetIds[index];
      const src =
        assetId === undefined ? undefined : keyframeThumbs.get(assetId);
      return {
        id: connection.inputKey,
        rank: row?.index ?? index + 1,
        label: row?.label ?? `Keyframe ${index + 1}`,
        time: connection.time ?? 0,
        ...(src === undefined ? {} : { src }),
      };
    }
  );
  const moveKeyframe = React.useCallback(
    (edgeId: string, time: number) =>
      writeKeyframeTime(edgeId, time, `${id}:keyframe-drag`),
    [id, writeKeyframeTime]
  );
  const endKeyframeDrag = React.useCallback(
    () => history.breakCoalescing(),
    [history]
  );
  const setLabeledReferences = React.useCallback(
    (next: boolean) => {
      history.record(
        "Change labeled references",
        () => reactFlow.updateNodeData(id, { labeledReferences: next }),
        { scope: fieldScope(id, ["labeledReferences"]) }
      );
    },
    [history, id, reactFlow]
  );
  // The popover's thumbnails: each reference framed as it will be sent, in
  // memory only. A picture used twice is shown once.
  const labeledPreviews = React.useCallback(async () => {
    if (!labeledConfig) {
      return [];
    }
    const previews: {
      name: string;
      url: string;
      width: number;
      height: number;
    }[] = [];
    const seen = new Set<string>();
    for (const assignment of referenceAssignments) {
      const ref = contractInventory.images.get(assignment.valueKey);
      const sourceId = liveEdges.find(
        (edge) => edge.id === assignment.connectionKey
      )?.source;
      const name = ownNodeName(liveNodes.find((node) => node.id === sourceId));
      if (!ref || name === undefined || seen.has(assignment.valueKey)) {
        continue;
      }
      seen.add(assignment.valueKey);
      const blob = await getMedia(ref.assetId);
      if (!blob) {
        continue;
      }
      const framed = await labeledConfig.frame(blob, name, labeledFit);
      if ("blob" in framed) {
        previews.push({
          name,
          url: URL.createObjectURL(framed.blob),
          width: framed.width,
          height: framed.height,
        });
      }
    }
    return previews;
  }, [
    contractInventory.images,
    getMedia,
    labeledConfig,
    labeledFit,
    liveEdges,
    liveNodes,
    referenceAssignments,
  ]);
  const imageInputs = React.useMemo(
    () =>
      mediaInput.filter((input) => {
        const ref = toMediaRef(input.payload);
        return ref !== undefined && isImageMediaRef(ref);
      }),
    [mediaInput]
  );
  const imageSources = React.useMemo(() => {
    const refs: MediaRef[] = [];
    for (const input of imageInputs) {
      const ref = toMediaRef(input.payload);
      if (ref && isImageMediaRef(ref)) {
        refs.push(ref);
      }
    }
    return refs;
  }, [imageInputs]);
  const hasImageInput = imageSources.length > 0;
  const effectiveCapabilities = capabilitiesForModel(
    effectiveModel,
    catalog.models
  );
  const mismatch = operationProjection
    ? null
    : imageInputMismatch({
        modelId: effectiveModel,
        capabilities: effectiveCapabilities,
        imageCount: imageSources.length,
      });
  const videoDescriptorError =
    !operationProjection && modality === "video"
      ? videoDescriptorMissing(effectiveModel, effectiveCapabilities)
      : null;
  const excess =
    !operationProjection && (modality === "image" || modality === "video")
      ? boundImageSources(imageInputs, effectiveCapabilities)
      : { sent: imageInputs, dropped: [] };
  // A wired camera path limits the node to models with camera controls.
  const cameraMismatch = operationProjection
    ? null
    : cameraControlMismatch({
        modelId: effectiveModel,
        capabilities: effectiveCapabilities,
        hasCameraPath: cameraWired,
      });
  const cameraNotice =
    operationProjection || !cameraWired || cameraMismatch !== null
      ? null
      : cameraPathNotice({
          modelId: effectiveModel,
          capabilities: effectiveCapabilities,
          path: cameraPath,
          imageWired:
            imageSources.length > 0 ||
            mediaInput.some((input) => input.datatype === "image"),
        });
  // Words a Camera Move sends are dropped by fal's camera-controls.
  const cameraSourceKinds = React.useMemo(
    () =>
      textSourceKinds({
        mediaInput,
        edges: liveEdges,
        nodes: liveNodes,
        promptConnections: [...systemConnections, ...userConnections],
      }),
    [liveEdges, liveNodes, mediaInput, systemConnections, userConnections]
  );
  const cameraWordsNotice = cameraWordsIgnoredNotice({
    cameraWired,
    textSourceKinds: cameraSourceKinds,
  });
  // Hidden while a notice already says the run cannot go ahead as wired.
  const runVariant =
    operationProjection ||
    effectiveModel === "" ||
    blockingError !== null ||
    mismatch !== null ||
    videoDescriptorError !== null ||
    cameraMismatch !== null ||
    cameraNotice !== null
      ? undefined
      : runVariantFor(
          effectiveModel,
          modality,
          excess.sent.length > 0,
          cameraWired
        );
  const detachImageWires = React.useCallback(() => {
    history.record(
      "Detach image",
      () => {
        const imageSourceIds = new Set(
          imageInputs.map((input) => input.sourceNodeId)
        );
        reactFlow.setEdges((edges) =>
          edges.filter(
            (edge) =>
              !(
                edge.target === id &&
                edge.targetHandle === handles.input &&
                imageSourceIds.has(edge.source)
              )
          )
        );
      },
      { scope: STRUCTURE_SCOPE }
    );
  }, [handles.input, history, id, imageInputs, reactFlow]);
  const detachCameraWire = React.useCallback(() => {
    history.record(
      "Detach camera path",
      () => {
        reactFlow.setEdges((edges) =>
          edges.filter(
            (edge) =>
              !(
                edge.target === id &&
                edge.targetHandle === handles.input &&
                edge.id === cameraInput?.edgeId
              )
          )
        );
      },
      { scope: STRUCTURE_SCOPE }
    );
  }, [handles.input, cameraInput?.edgeId, history, id, reactFlow]);
  const reorderInputWire = React.useCallback(
    (from: number, to: number) => {
      history.record(
        "Reorder input",
        () => {
          reactFlow.setEdges((edges) => [
            // The spread is the `readonly E[]` to React Flow `Edge[]` hop, so
            // it drops the identity return `moveFaninEdge` gives for a no-op.
            ...moveFaninEdge(
              edges,
              id,
              handles.input,
              (nodeId) => liveNodes.some((node) => node.id === nodeId),
              from,
              to
            ),
          ]);
        },
        { scope: STRUCTURE_SCOPE }
      );
    },
    [handles.input, history, id, liveNodes, reactFlow]
  );

  const detachInputWire = React.useCallback(
    (edgeId: string) => {
      // Returned, not voided: `deleteElements` runs `onBeforeDelete` first,
      // so the edge is still there when this callback returns. The step
      // stays open until the promise settles.
      history.record(
        "Detach input",
        () => reactFlow.deleteElements({ edges: [{ id: edgeId }] }),
        { scope: STRUCTURE_SCOPE }
      );
    },
    [history, reactFlow]
  );
  const mediaAdapter = config.media?.adapter ?? NO_MEDIA_ADAPTER;
  const mediaNodeData = getVideoJobNodeState(data);
  // A text node reads no ledger: `videoBatch` is absent from its data.
  const mediaModality: MediaJobModality =
    modality === "audio" ? "audio" : modality === "image" ? "image" : "video";
  // Set when an image run's version lands, so the batch can stamp its run.
  const imageCommittedRef = React.useRef(false);
  const mediaBatch = useMediaJobBatch({
    generation: config.generation,
    generationKind: modality,
    projectMedia: (media, version) =>
      flushSync(() =>
        reactFlow.updateNodeData(id, {
          media:
            effectiveLlmVersionMedia(
              version,
              reactFlow.getNode(id)?.data.audioTakeChoices
            ) ?? media,
        })
      ),
    nodeId: id,
    data,
    modality: mediaModality,
    adapter: mediaAdapter.jobs,
    history: llmHistory.history,
    historyHydrated: isHistoryHydrated,
    liveModalityMatches: modality === mediaModality,
    onMediaCommitted: async (jobId, media, context, mock) => {
      if (!isHistoryHydrated) {
        return { ok: false, error: "History is not hydrated" };
      }
      // The version id is the job id; video keeps the batch start, an image
      // its own run's first submit.
      let acceptedContext = context;
      const { gen } = context;
      if (
        gen &&
        (gen.operation === "depth-estimation" ||
          (gen.modality === "image" &&
            parseModelRef(gen.modelRef)?.host === MODEL_HOST_IDS.kie))
      ) {
        const status = await mediaAdapter.jobs.status(jobId);
        if (!status.ok || status.status.accepted === undefined) {
          return {
            ok: false,
            error:
              "Accepted operation details are unavailable; check this job again",
          };
        }
        acceptedContext = {
          ...context,
          gen: withAcceptedProvenance(gen, status.status.accepted),
        };
      }
      const version = videoVersionOptions(
        jobId,
        acceptedContext,
        mock,
        Date.now()
      );
      if (!version.ok) {
        return { ok: false, error: version.error };
      }
      try {
        const appended = await llmHistory.appendMediaVersion(
          media,
          version.options
        );
        if (appended.ok && mediaModality === "image") {
          imageCommittedRef.current = true;
        }
        return appended;
      } catch (cause) {
        return {
          ok: false,
          error:
            cause instanceof Error ? cause.message : "History write failed",
        };
      }
    },
    selectBatchWinner: async (batchId, liveModalityMatches) => {
      if (liveModalityMatches) {
        return await selectNewestVersion(batchId);
      }
      return { ok: true };
    },
    notify: config.notify,
  });
  const mediaKindTitle = mediaModality === "image" ? "Image" : "Video";

  const resolveRunInputs = React.useCallback(
    async (
      mock: boolean,
      row?: GeneratorSequenceRow,
      graph?: {
        nodes: ReturnType<typeof reactFlow.getNodes>;
        edges: ReturnType<typeof reactFlow.getEdges>;
      }
    ): Promise<ResolveLlmRunInputsResult> => {
      if (!isHistoryHydrated || isHistorySelecting) {
        return {
          ok: false,
          outcome: { ok: false, error: "LLM history is still loading" },
        };
      }

      const runsNow = $flowRuns.get();
      const completionsNow = $flowLlmCompletions.get();
      const allNodes = graph?.nodes ?? reactFlow.getNodes();
      const allEdges = graph?.edges ?? reactFlow.getEdges();
      const inputResolved = resolveSocket(
        handles.input,
        allNodes,
        allEdges,
        runsNow,
        completionsNow
      );
      const wiredInputs: readonly LlmResolvedInput[] = Array.isArray(
        inputResolved
      )
        ? inputResolved.filter(isModelInput)
        : [];
      const systemResolved = resolveSocket(
        handles.system,
        allNodes,
        allEdges,
        runsNow,
        completionsNow
      );
      const userResolved = resolveSocket(
        handles.user,
        allNodes,
        allEdges,
        runsNow,
        completionsNow
      );
      const modelResolved = resolveSocket(
        handles.model,
        allNodes,
        allEdges,
        runsNow,
        completionsNow
      );

      const runModel =
        modelWiredCount > 0 ? (wiredText(modelResolved) ?? "") : model;
      const runModelRow = catalog.models.find((entry) => entry.id === runModel);
      const projection = runModelRow?.operationProjection;
      const runIssue = modelAccessIssue(
        $modelCatalog.get(),
        config.modality,
        runModel
      );
      if (runIssue) {
        return { ok: false, outcome: { ok: false, error: runIssue } };
      }
      if (
        isSunoAudioModelRef(runModel) &&
        !runModelRow?.operationSummaries?.some(
          ({ availability }) => availability.state === "available"
        )
      ) {
        return {
          ok: false,
          outcome: {
            ok: false,
            error:
              "Suno needs an available operation and a compatible generation session.",
          },
        };
      }
      const hasUserWire = allEdges.some(
        (edge) => edge.target === id && edge.targetHandle === handles.user
      );
      const authoredPrompt =
        row?.prompt ??
        (hasUserWire
          ? (wiredText(userResolved) ?? "")
          : config.modality === "audio"
            ? readAudioDirection(
                allNodes.find((node) => node.id === id)?.data ?? { userPrompt },
                runModel
              )
            : userPrompt);
      if (row && !projection) {
        return {
          ok: false,
          outcome: {
            ok: false,
            error:
              "Choose a model with a reviewed operation for sequence generation.",
          },
        };
      }
      if (
        projection &&
        (config.modality === "image" ||
          config.modality === "video" ||
          config.modality === "audio")
      ) {
        const inventory = await readInventoryImageFacts(
          withPairFrames(
            buildInputInventory(
              wiredInputs,
              allEdges,
              false,
              Boolean(
                projection.selectionPolicy.outputs.find(
                  (output) => output.modality === config.modality
                )?.keyframesOperationId
              )
            ),
            row?.kind === "pair" ? row : undefined
          ),
          async (ref) => (await getMedia(ref.assetId)) ?? null
        );
        const outputModality = config.modality;
        const resolveWith = (
          connections: typeof inventory.connections,
          user: string
        ): ReturnType<typeof resolveOperation> =>
          resolveOperation(
            {
              lookupApprovedModel: (ref) =>
                ref === projection.modelRef ? projection : undefined,
            },
            {
              modelRef: runModel,
              outputModality,
              connections,
              user,
              context:
                systemWiredCount > 0
                  ? (wiredText(systemResolved) ?? "")
                  : systemPrompt,
              settings: isSunoAudioModelRef(runModel)
                ? sunoAudioSettings(runModel, settings)
                : (settingIntent.explicitKeys[outputModality] ?? []).map(
                    (key) => ({
                      key,
                      value:
                        outputModality === "audio"
                          ? (settings.audio?.[
                              key === "duration"
                                ? "duration"
                                : key === "loop"
                                  ? "loop"
                                  : "promptInfluence"
                            ] ?? "")
                          : outputModality === "video"
                            ? (videoSettingValues[key] ?? "")
                            : (imageSettingValues?.[key] ?? ""),
                      origin: "explicit",
                    })
                  ),
            }
          );
        const refuse = (error: string): ResolveLlmRunInputsResult => ({
          ok: false,
          outcome: { ok: false, error },
        });
        if (runModel === SUNO_MUSIC_MODEL_REF) {
          const issues = sunoMusicIssues(settings, projection.operations[0]);
          if (issues.length > 0) {
            return refuse(issues.map(({ message }) => message).join(" "));
          }
        }
        const draft = resolveWith(inventory.connections, authoredPrompt);
        if (draft.operationId === undefined && draft.state === "blocked") {
          return refuse(draft.issues.map((issue) => issue.message).join(" "));
        }
        const strategy = projection.operations.find(
          (operation) => operation.operationId === draft.operationId
        )?.strategy.id;
        const namedReferences =
          outputModality === "video" && strategy === "reference-images";
        const isReferenceVideo =
          namedReferences || strategy === "reference-video";
        const prompt =
          hasUserWire || outputModality !== "video"
            ? { text: authoredPrompt }
            : resolveReferencePrompt(
                authoredPrompt,
                isReferenceVideo
                  ? collectReferenceInputs(
                      wiredInputs,
                      allEdges,
                      inventory,
                      namedReferences
                    )
                  : [],
                draft.assignments,
                missingName,
                namedReferences,
                parseModelRef(runModel)?.host === MODEL_HOST_IDS.kie
                  ? kieReferenceName
                  : undefined
              );
        if (prompt.missing) {
          return refuse(
            `Reconnect, replace, or remove @${prompt.missing.name} in User.`
          );
        }
        const firstPlan =
          prompt.text === authoredPrompt
            ? draft
            : resolveWith(inventory.connections, prompt.text);
        if (firstPlan.state !== "ready") {
          return refuse(
            firstPlan.issues.map((issue) => issue.message).join(" ")
          );
        }
        if (
          row?.kind === "pair" &&
          !(
            firstPlan.assignments.some(
              (use) =>
                use.connectionKey === "pair:firstFrame" &&
                use.role === "firstFrame"
            ) &&
            firstPlan.assignments.some(
              (use) =>
                use.connectionKey === "pair:lastFrame" &&
                use.role === "lastFrame"
            )
          )
        ) {
          return refuse(
            "Choose a video model that accepts a first frame and a last frame."
          );
        }
        let plan = firstPlan;
        let sendInventory = inventory;
        let originals: MediaRef[] | undefined;
        let context =
          systemWiredCount > 0
            ? (wiredText(systemResolved) ?? "")
            : systemPrompt;
        // Labeled: each Reference goes framed with its source's name, and the
        // operation is resolved again so the model's limits see the framed
        // files. The sentences open the one Context input.
        const labeledConfig = config.labeledReferences;
        const labeled =
          labeledConfig !== undefined &&
          config.modality === "image" &&
          allNodes.find((node) => node.id === id)?.data.labeledReferences ===
            true &&
          plan.assignments.some(
            (assignment) => assignment.role === "references"
          );
        if (labeled) {
          const framedRun = await frameReferencesForRun({
            plan,
            inventory,
            nodes: allNodes,
            edges: allEdges,
            config: labeledConfig,
            fit: referenceFrameFit(
              projection.operations.find(
                (operation) => operation.operationId === plan.operationId
              )?.constraints.references
            ),
            get: getMedia,
            put: (blob) => putMedia(blob),
          });
          if (!framedRun.ok) {
            return refuse(framedRun.error);
          }
          sendInventory = withFramedReferences(inventory, framedRun.framed);
          originals = [...framedRun.framed.keys()].flatMap((key) => {
            const clean = inventory.images.get(key);
            return clean === undefined ? [] : [clean];
          });
          const labeledPlan = resolveWith(
            sendInventory.connections,
            prompt.text
          );
          if (labeledPlan.state !== "ready") {
            return refuse(
              labeledPlan.issues.map((issue) => issue.message).join(" ")
            );
          }
          plan = labeledPlan;
          context = foldSentences(
            labeledConfig.sentences(framedRun.names),
            context
          );
        }
        const issue = modelAccessIssue(
          $modelCatalog.get(),
          outputModality,
          runModel,
          plan.operationId
        );
        if (issue) {
          return refuse(issue);
        }
        const selected = projection.operations.find(
          (operation) => operation.operationId === plan.operationId
        );
        const cap = selected?.constraints.request.maxBytes;
        return {
          ok: true,
          value: {
            kind: "contract",
            originals,
            generateSeed:
              selected?.settings.seed?.allowedOrigins.includes("generated") ===
              true,
            maxRequestBytes:
              cap?.kind === "known" ? cap.value : MAX_REQUEST_BODY_BYTES,
            input: freezeOperationSubmit(plan, sendInventory, mock, {
              outputModality: config.modality,
              user: prompt.text,
              context,
            }),
            gen: {
              ...operationRunSettings(config.modality, plan.settings),
              modelRef: runModel,
              modelName:
                catalog.models.find((entry) => entry.id === runModel)?.name ??
                runModel,
              operation: plan.operationId,
            },
          },
        };
      }
      if (config.modality === "video" && !hasUserWire) {
        const { missing } = resolveReferencePrompt(
          authoredPrompt,
          [],
          [],
          missingName
        );
        if (missing) {
          return {
            ok: false,
            outcome: {
              ok: false,
              error: `Remove @${missing.name} or select a reference-video model.`,
            },
          };
        }
      }
      // A wire always counts, and a source that produced nothing stops the
      // run: its label is not a request, the node's own model is not the one
      // wired, and a missing context changes the answer. The planner blocks
      // on such a source first (`requiredInputHandles`); this is the backstop
      // for one that emptied while the run was starting. A wired socket's
      // value is its wired text alone, never the node's hidden typed value.
      const wiredUser =
        userWiredCount > 0 ? wiredText(userResolved) : undefined;
      if (wiredUser === null) {
        return {
          ok: false,
          outcome: { ok: false, error: "A prompt is required" },
        };
      }
      const emptyInputs = emptyWiredInputsError(
        projection && config.modality === "text"
          ? wiredInputs.filter(
              (input) =>
                readInputIntent(
                  allEdges.find((edge) => edge.id === input.edgeId)?.data
                ).kind !== "excluded"
            )
          : wiredInputs
      );
      if (emptyInputs !== null) {
        return { ok: false, outcome: { ok: false, error: emptyInputs } };
      }
      const wiredSystem =
        systemWiredCount > 0 ? wiredText(systemResolved) : undefined;
      if (wiredSystem === null) {
        return {
          ok: false,
          outcome: { ok: false, error: "Context produced nothing" },
        };
      }
      const wiredModel =
        modelWiredCount > 0 ? wiredText(modelResolved) : undefined;
      if (wiredModel === null) {
        return {
          ok: false,
          outcome: { ok: false, error: "Model produced nothing" },
        };
      }
      const resolvedModel = wiredModel ?? model;
      const resolvedSystem = wiredSystem ?? systemPrompt;
      const resolvedUser = wiredUser ?? userPrompt;
      const runModality = config.modality;

      if (runModality === "image" || runModality === "video") {
        const runCameraInput = wiredInputs.find(
          (input) => input.datatype === "cameraPath"
        );
        const runCameraWired =
          runModality === "video" && runCameraInput !== undefined;
        const promptSeed = composeMediaPrompt([
          resolvedSystem,
          resolvedUser,
          ...wiredInputs
            .filter(
              (input) =>
                input.datatype !== "image" && input.datatype !== "cameraPath"
            )
            .map((input) => payloadToString(input.payload)),
        ]);
        // With a camera path the prompt is optional: left blank, the provider
        // keeps the scene still and moves only the camera.
        if (promptSeed.trim() === "" && !runCameraWired) {
          return {
            ok: false,
            outcome: { ok: false, error: "A prompt is required" },
          };
        }
        const prompt = stampMediaPrompt({
          system: resolvedSystem,
          user: resolvedUser,
          inputs: wiredInputs.filter(
            (input) => input.datatype !== "cameraPath"
          ),
        });
        const sources = wiredInputs.reduce<MediaRef[]>((refs, input) => {
          const ref = toMediaRef(input.payload);
          if (ref && isImageMediaRef(ref)) {
            refs.push(ref);
          }
          return refs;
        }, []);
        const runImageInputs = wiredInputs.filter((input) => {
          const ref = toMediaRef(input.payload);
          return ref !== undefined && isImageMediaRef(ref);
        });
        if (runModality === "image") {
          const runCapabilities = capabilitiesForModel(
            resolvedModel,
            catalog.models
          );
          const runMismatch = imageInputMismatch({
            modelId: resolvedModel,
            capabilities: runCapabilities,
            imageCount: runImageInputs.length,
          });
          if (runMismatch !== null) {
            return {
              ok: false,
              outcome: { ok: false, error: runMismatch.message },
            };
          }
          const bounded = boundImageSources(runImageInputs, runCapabilities);
          const boundedSources = bounded.sent.reduce<MediaRef[]>(
            (refs, input) => {
              const ref = toMediaRef(input.payload);
              if (ref && isImageMediaRef(ref)) {
                refs.push(ref);
              }
              return refs;
            },
            []
          );
          const imageSettings = pickSupportedSettings(
            settings.image,
            runCapabilities
          );
          const imageDraft = buildGenerationDraft({
            modelRef: resolvedModel,
            modality: "image",
            hasImageInput: bounded.sent.length > 0,
            settings: imageSettings,
            models: catalog.models,
          });
          if (!imageDraft.ok) {
            return {
              ok: false,
              outcome: { ok: false, error: imageDraft.error },
            };
          }
          return {
            ok: true,
            value: {
              kind: "image",
              model: resolvedModel,
              prompt,
              sources: boundedSources,
              settings: imageSettings,
              gen: imageDraft.draft,
            },
          };
        }
        const runCapabilities = capabilitiesForModel(
          resolvedModel,
          catalog.models
        );
        const missingVideoDescriptor = videoDescriptorMissing(
          resolvedModel,
          runCapabilities
        );
        if (missingVideoDescriptor !== null) {
          return {
            ok: false,
            outcome: { ok: false, error: missingVideoDescriptor },
          };
        }
        const runCameraPath = runCameraInput
          ? readCameraPath(runCameraInput.payload)
          : undefined;
        if (runCameraWired && runCameraPath === undefined) {
          return {
            ok: false,
            outcome: {
              ok: false,
              error: "The wired camera path is not one fal would take.",
            },
          };
        }
        // The path's own length is the clip's length.
        const pickedVideoSettings = pickSupportedVideoSettings(
          runCameraPath === undefined
            ? settings.video
            : { ...settings.video, duration: runCameraPath.duration },
          runCapabilities,
          runCameraPath !== undefined
        );
        if (!pickedVideoSettings.ok) {
          return {
            ok: false,
            outcome: { ok: false, error: pickedVideoSettings.error },
          };
        }
        const sourceLimitError = validateVideoSourceCount(sources.length);
        if (sourceLimitError !== null) {
          return {
            ok: false,
            outcome: { ok: false, error: sourceLimitError },
          };
        }
        const boundedSources = boundImageSources(
          runImageInputs,
          runCapabilities
        );
        const videoSources = boundedSources.sent.reduce<MediaRef[]>(
          (refs, input) => {
            const ref = toMediaRef(input.payload);
            if (ref && isImageMediaRef(ref)) {
              refs.push(ref);
            }
            return refs;
          },
          []
        );
        const videoDraft = buildGenerationDraft({
          modelRef: resolvedModel,
          modality: "video",
          hasImageInput: boundedSources.sent.length > 0,
          hasCameraPath: runCameraWired,
          settings: pickedVideoSettings.settings,
          models: catalog.models,
        });
        if (!videoDraft.ok) {
          return {
            ok: false,
            outcome: { ok: false, error: videoDraft.error },
          };
        }
        return {
          ok: true,
          value: {
            kind: "video",
            model: resolvedModel,
            prompt,
            source: videoSources[0] ?? null,
            sourceCount: sources.length,
            ...(runCameraPath === undefined
              ? {}
              : { cameraTrajectory: runCameraPath.keyframes }),
            settings: pickedVideoSettings.settings,
            gen: videoDraft.draft,
          },
        };
      }

      if (projection && runModality === "text") {
        try {
          const inventory = await readInventoryImageFacts(
            buildInputInventory(wiredInputs, allEdges, false),
            async (ref) => (await getMedia(ref.assetId)) ?? null
          );
          const values: Record<string, string | number | undefined> =
            settings.text ?? {};
          const plan = resolveOperation(
            {
              lookupApprovedModel: (ref) =>
                ref === projection.modelRef ? projection : undefined,
            },
            {
              modelRef: resolvedModel,
              outputModality: "text",
              user: resolvedUser,
              context: resolvedSystem,
              connections: inventory.connections,
              settings: settingIntent.explicitKeys.text.map((key) => ({
                key,
                value: values[key] ?? "",
                origin: "explicit",
              })),
            }
          );
          if (plan.state !== "ready") {
            return {
              ok: false,
              outcome: {
                ok: false,
                error: plan.issues.map((issue) => issue.message).join(" "),
              },
            };
          }
          const issue = modelAccessIssue(
            $modelCatalog.get(),
            "text",
            resolvedModel,
            plan.operationId
          );
          if (issue) {
            return { ok: false, outcome: { ok: false, error: issue } };
          }
          const frozen = freezeTextSubmit(plan, inventory, {
            user: resolvedUser,
            context: resolvedSystem,
            inputs: wiredInputs,
            mock,
          });
          const files = await resolveSubmissionFiles(
            frozen,
            async (ref) => (await getMedia(ref.assetId)) ?? null
          );
          if (!files) {
            return {
              ok: false,
              outcome: {
                ok: false,
                error: "An assigned image is no longer stored",
              },
            };
          }
          return {
            ok: true,
            value: {
              kind: "text",
              body: { version: 2, manifest: frozen.manifest, files },
              frozen,
              gen: {
                modality: "text",
                modelRef: resolvedModel,
                modelName:
                  catalog.models.find((entry) => entry.id === resolvedModel)
                    ?.name ?? resolvedModel,
                operation: plan.operationId,
                settings: Object.fromEntries(
                  plan.settings.map((setting) => [setting.key, setting.value])
                ),
              },
            },
          };
        } catch (error) {
          return {
            ok: false,
            outcome: {
              ok: false,
              error:
                error instanceof Error
                  ? error.message
                  : "Input resolution failed",
            },
          };
        }
      }
      // Every wired input has produced by now (checked above), so each one is
      // something to ask about.
      if (!hasRunnableLlmContent(resolvedUser, wiredInputs.length)) {
        return {
          ok: false,
          outcome: { ok: false, error: "A prompt is required" },
        };
      }
      try {
        const body = await buildLlmMessages({
          model: resolvedModel,
          settings: settings.text,
          system: resolvedSystem,
          userPrompt: resolvedUser,
          inputs: wiredInputs,
          loadAsset: getMedia,
        });
        const textDraft = buildGenerationDraft({
          modelRef: resolvedModel,
          modality: "text",
          hasImageInput: wiredInputs.some((input) => {
            const ref = toMediaRef(input.payload);
            return ref !== undefined && isImageMediaRef(ref);
          }),
          settings: settings.text,
          models: catalog.models,
        });
        if (!textDraft.ok) {
          return { ok: false, outcome: { ok: false, error: textDraft.error } };
        }
        return {
          ok: true,
          value: { kind: "text", body, gen: textDraft.draft },
        };
      } catch (error) {
        return {
          ok: false,
          outcome: {
            ok: false,
            error:
              error instanceof Error
                ? error.message
                : "Input resolution failed",
          },
        };
      }
    },
    [
      catalog.models,
      config.modality,
      getMedia,
      handles.input,
      handles.model,
      handles.system,
      handles.user,
      id,
      isHistoryHydrated,
      isHistorySelecting,
      missingName,
      model,
      modelWiredCount,
      reactFlow,
      resolveSocket,
      settings,
      settingIntent,
      imageSettingValues,
      videoSettingValues,
      systemPrompt,
      systemWiredCount,
      userPrompt,
      userWiredCount,
    ]
  );

  const runIteration = React.useCallback(
    async (
      inputs: Extract<ResolvedLlmRunInputs, { kind: "text" }>,
      signal: AbortSignal,
      run: { runId: string; launchIndex: number; batchId: string },
      isCurrent: () => boolean
    ): Promise<NodeRunOutcome> => {
      const result = await runTextIteration({
        body: inputs.body,
        signal,
        streamAdapter: config.streamAdapter,
        onDelta: (delta, channel) =>
          appendLlmRunDelta(id, run.runId, delta, channel),
      });
      if (signal.aborted || !isCurrent()) {
        return { ok: false, error: ABORTED_ERROR };
      }
      if (!result.ok) {
        if (result.reason === "contract_changed") {
          $modelCatalogRefresh.set($modelCatalogRefresh.get() + 1);
        }
        finishLlmRun(
          id,
          run.runId,
          result.error === ABORTED_ERROR ? "aborted" : "failed"
        );
        return { ok: false, error: result.error };
      }

      finishLlmRun(id, run.runId, "done");
      await appendCompletion(
        {
          nodeId: id,
          text: runStreamTextFor(id, run.runId) ?? result.text,
          reasoning: runStreamReasoningFor(id, run.runId) ?? result.reasoning,
          isStreaming: false,
          error: null,
          startedAt: result.startedAt,
          finishedAt: result.finishedAt,
        },
        {
          select: false,
          id: run.runId,
          batchId: run.batchId,
          launchIndex: run.launchIndex,
          gen: { ...inputs.gen, mock: result.mock },
        }
      );
      recordFlowRun({
        nodeId: id,
        kind: config.kind,
        ranAt: Date.now(),
        payload: result.text,
      });
      return { ok: true };
    },
    [appendCompletion, config.kind, config.streamAdapter, id]
  );

  const runConfigured = React.useCallback(
    async (
      action?: SequenceRowAction,
      admitted?: FinishCanvasActivity
    ): Promise<NodeRunOutcome> => {
      if (sandbox) {
        return { ok: false, error: "Runs are disabled in this demo." };
      }
      // Nothing writes a history that could not be read (D12); a cascade calls
      // this runner directly, so the button's own gate is not enough.
      if (llmHistory.unreadableReason !== null) {
        return { ok: false, error: HISTORY_UNREADABLE_RUN_ERROR };
      }
      // The Run footer holds these off too, but a cascade calls this runner
      // directly, and a new batch would go ahead past the one the ledger holds.
      if (modality !== "text" && mediaBatch.hasActiveBatch) {
        return {
          ok: false,
          error:
            modality === "image"
              ? IMAGE_BATCH_OPEN_ERROR
              : VIDEO_BATCH_OPEN_ERROR,
        };
      }
      if (mediaBatch.blocksNewRun) {
        return { ok: false, error: VIDEO_JOB_NEEDS_ATTENTION_ERROR };
      }
      if (blockingError !== null) {
        return { ok: false, error: blockingError };
      }
      if (mismatch !== null) {
        return { ok: false, error: mismatch.message };
      }
      if (videoDescriptorError !== null) {
        return { ok: false, error: videoDescriptorError };
      }
      if (cameraMismatch !== null) {
        return { ok: false, error: cameraMismatch.message };
      }
      if (cameraNotice !== null) {
        return { ok: false, error: cameraNotice };
      }
      const ticket = mediaBatch.generation.capture();
      if (ticket.mode === "blocked") {
        return {
          ok: false,
          error: "Server generation is unavailable on this canvas.",
        };
      }
      if (ticket.mode === "server" && mediaBatch.hasActiveBatch) {
        return { ok: false, error: "A generation batch is already open." };
      }
      const graph = {
        nodes: reactFlow.getNodes(),
        edges: reactFlow.getEdges(),
      };
      const nodeData = graph.nodes.find((node) => node.id === id)?.data;
      const wiredSequence = readGeneratorSequence(
        handles.input,
        sequenceSource,
        id,
        graph.nodes,
        graph.edges,
        nodeData?.sequencePairPrompts
      );
      const userOverridesSequence =
        wiredSequence?.kind === "prompt" &&
        hasUserPromptOverride(
          nodeData?.userPrompt,
          graph.edges.some(
            (edge) => edge.target === id && edge.targetHandle === handles.user
          )
        );
      const currentSequence = userOverridesSequence ? undefined : wiredSequence;
      if (action && !currentSequence) {
        return {
          ok: false,
          error: userOverridesSequence
            ? "Clear the User prompt to run a sequence row."
            : "The sequence is no longer connected.",
        };
      }
      const mock = llmMockEnabled();
      let resolved: ResolveLlmRunInputsResult;
      if (currentSequence) {
        if (!isHistoryHydrated || isHistorySelecting) {
          return { ok: false, error: "Generation history is still loading." };
        }
        const prepared = await prepareSequenceChildren({
          sequence: currentSequence,
          action,
          runCount,
          history: llmHistory.history,
          resolve: async (row) => {
            const result = await resolveRunInputs(mock, row, graph);
            if (!result.ok) {
              return result.outcome;
            }
            if (result.value.kind !== "contract") {
              return {
                ok: false,
                error: "This model does not accept sequence runs.",
              };
            }
            return { ok: true, child: result.value };
          },
        });
        if (!prepared.ok) {
          return prepared;
        }
        const first = prepared.children[0];
        if (!first) {
          if (action?.recipe === "missing") {
            config.notify("All pairs already have the requested clips.");
            return { ok: true };
          }
          return { ok: false, error: "The sequence is empty." };
        }
        resolved = {
          ok: true,
          value: { kind: "contract", ...first, children: prepared.children },
        };
      } else {
        resolved = await resolveRunInputs(mock);
      }
      if (mock !== llmMockEnabled()) {
        return { ok: false, error: MOCK_MODE_CHANGED };
      }
      if (!mediaBatch.generation.sameMode(ticket)) {
        return { ok: false, error: ABORTED_ERROR };
      }
      if (!resolved.ok) {
        return resolved.outcome;
      }

      if (
        resolved.value.kind === "contract" ||
        resolved.value.kind === "video" ||
        resolved.value.kind === "image"
      ) {
        const media = resolved.value;
        const suno =
          media.kind === "contract" &&
          isSunoAudioModelRef(media.input.manifest.modelRef);
        if (
          suno &&
          (ticket.mode !== "server" || media.children !== undefined)
        ) {
          return {
            ok: false,
            error:
              "Suno needs a compatible server generation session and runs one request at a time.",
          };
        }
        const count = suno
          ? 1
          : media.kind === "contract" && media.children
            ? media.children.length
            : runCount;
        dispatchRunLifecycle(id, { type: "start" });
        startLlmBatch(id, count);
        imageCommittedRef.current = false;
        try {
          const outcome = await mediaBatch.run(
            media.kind === "contract"
              ? {
                  version: 2,
                  modality:
                    media.input.manifest.outputModality === "audio"
                      ? "audio"
                      : media.input.manifest.outputModality === "video"
                        ? "video"
                        : "image",
                  input: media.input,
                  generateSeed: media.generateSeed,
                  originals: media.originals,
                  maxRequestBytes: media.maxRequestBytes,
                  runCount: count,
                  children: media.children,
                  gen: media.gen,
                }
              : media.kind === "image"
                ? {
                    modality: "image",
                    model: media.model,
                    prompt: media.prompt,
                    sources: media.sources,
                    ...(media.settings === undefined
                      ? {}
                      : { settings: media.settings }),
                    runCount,
                    gen: media.gen,
                  }
                : {
                    modality: "video",
                    model: media.model,
                    prompt: media.prompt,
                    source: media.source,
                    sourceCount: media.sourceCount,
                    ...(media.cameraTrajectory === undefined
                      ? {}
                      : { cameraTrajectory: media.cameraTrajectory }),
                    settings: media.settings,
                    runCount,
                    gen: media.gen,
                  },
            ticket,
            admitted
          );
          if (outcome.ok) {
            // An image batch that landed a version stamps the node, as image
            // runs always have. Video never stamps.
            if (
              (media.kind === "contract" || media.kind === "image") &&
              (imageCommittedRef.current ||
                (ticket.mode === "server" && modality === "image"))
            ) {
              recordFlowRun({
                nodeId: id,
                kind: config.kind,
                ranAt: Date.now(),
                payload: "",
              });
            }
            dispatchRunLifecycle(id, { type: "succeed" });
            return outcome;
          }
          if (outcome.error === ABORTED_ERROR) {
            dispatchRunLifecycle(id, { type: "reset" });
            return outcome;
          }
          dispatchRunLifecycle(id, {
            type: "fail",
            error: outcome.error ?? "Run failed",
          });
          return outcome;
        } finally {
          clearLlmBatchProgress(id);
        }
      }

      const textInputs = resolved.value;
      if (ticket.mode === "server") {
        if (textInputs.frozen === undefined) {
          return {
            ok: false,
            error:
              "This model requires an approved operation to run on the server.",
          };
        }
        dispatchRunLifecycle(id, { type: "start" });
        const outcome = await mediaBatch.generation.run(
          {
            input: textInputs.frozen,
            gen: textInputs.gen,
            runCount,
          },
          ticket,
          admitted
        );
        if (outcome.ok) {
          recordFlowRun({
            nodeId: id,
            kind: config.kind,
            ranAt: Date.now(),
            payload: $flowLlmCompletions.get()[id]?.text ?? "",
          });
          dispatchRunLifecycle(id, { type: "succeed" });
        } else if (outcome.error === ABORTED_ERROR) {
          dispatchRunLifecycle(id, { type: "reset" });
        } else {
          dispatchRunLifecycle(id, {
            type: "fail",
            error: outcome.error ?? "Run failed",
          });
        }
        return outcome;
      }
      const batchId = crypto.randomUUID();
      const plan = Array.from({ length: runCount }, (_, launchIndex) => ({
        runId: crypto.randomUUID(),
        launchIndex,
        batchId,
      }));
      let firstError: string | null = null;
      startLlmRunBatch(id, batchId, plan);
      startLlmBatch(id, runCount);
      dispatchRunLifecycle(id, { type: "start" });
      const isCurrent = () => mediaBatch.generation.bridgeCurrent(ticket);
      const stopWatching = mediaBatch.generation.watchMode(() => {
        if (!isCurrent()) {
          for (const controller of runControllersRef.current) {
            controller.abort();
          }
        }
      });

      try {
        const result = await runLlmBatch({
          count: runCount,
          limit: LLM_RUN_CONCURRENCY.text,
          shouldStop: () => !isCurrent(),
          onSettled: (_iteration, outcome) => {
            if (outcome !== "aborted") {
              recordLlmBatchSettle(id, outcome === "ok" ? "ok" : "failed");
            }
          },
          runOnce: async (iteration) => {
            const run = plan[iteration - 1];
            if (!run) {
              return "failed";
            }
            if (mock !== llmMockEnabled()) {
              finishLlmRun(id, run.runId, "failed");
              firstError ??= MOCK_MODE_CHANGED;
              return "failed";
            }
            const controller = new AbortController();
            runControllersRef.current.add(controller);
            try {
              const outcome = await runIteration(
                textInputs,
                controller.signal,
                run,
                isCurrent
              );
              if (outcome.ok) {
                return "ok";
              }
              if (outcome.error === ABORTED_ERROR) {
                return "aborted";
              }
              firstError ??= outcome.error ?? "Run failed";
              return "failed";
            } finally {
              runControllersRef.current.delete(controller);
            }
          },
        });

        if (!isCurrent()) {
          if (!ticket.signal.aborted) {
            dispatchRunLifecycle(id, { type: "reset" });
          }
          return { ok: false, error: ABORTED_ERROR };
        }
        if (result.completed > 0) {
          const selection = await selectNewestVersion();
          if (!isCurrent()) {
            if (!ticket.signal.aborted) {
              dispatchRunLifecycle(id, { type: "reset" });
            }
            return { ok: false, error: ABORTED_ERROR };
          }
          if (!selection.ok) {
            dispatchRunLifecycle(id, {
              type: "fail",
              error: selection.error,
            });
            return { ok: false, error: selection.error };
          }
          dispatchRunLifecycle(id, { type: "succeed" });
          if (result.failed > 0) {
            config.notify(`${result.failed} of ${runCount} runs failed`);
          }
          return { ok: true };
        }
        if (result.aborted > 0) {
          dispatchRunLifecycle(id, { type: "reset" });
          return { ok: false, error: ABORTED_ERROR };
        }
        const message = firstError ?? "Run failed";
        dispatchRunLifecycle(id, { type: "fail", error: message });
        return { ok: false, error: message };
      } finally {
        stopWatching();
        if ($flowLlmRunStreams.get()[id]?.batchId === batchId) {
          clearLlmBatchProgress(id);
          clearLlmRunBatch(id);
        }
      }
    },
    [
      blockingError,
      isHistoryHydrated,
      isHistorySelecting,
      llmHistory.history,
      reactFlow,
      sequenceSource,
      handles.input,
      handles.user,
      cameraMismatch,
      cameraNotice,
      llmHistory.unreadableReason,
      config.kind,
      config.notify,
      id,
      mediaBatch,
      mismatch,
      modality,
      resolveRunInputs,
      runCount,
      runIteration,
      sandbox,
      selectNewestVersion,
      videoDescriptorError,
    ]
  );

  const [footerState, setFooterState] = React.useState<
    "idle" | "ready" | "running"
  >();
  const isRunning =
    footerState === "running" ||
    isLocallyRunning ||
    (mediaBatch.generation.mode !== "legacy" && mediaBatch.hasActiveBatch);
  const isMediaRunning =
    modality !== "text" &&
    ["queued", "running", "downloading", "validating", "storing"].includes(
      mediaBatch.phase
    );

  const hasRunnableContent =
    (!sequence || (sequence.rows.length > 0 && Boolean(operationProjection))) &&
    !missingReference &&
    (contractPlan
      ? contractPlan.state !== "blocked" &&
        musicIssues.length === 0 &&
        labelIssueMap.size === 0
      : hasRunnableLlmContent(
          effectiveUserPrompt,
          inputWiredCount,
          userDriven
        ));
  const status = deriveStatus(hasRunnableContent, isRunning, llmError);

  const mediaStatus = getMediaNodeState(mediaBatch.phase, {
    hasOutput: mediaNodeData.media !== null,
    runnable: footerState ? footerState === "ready" : hasRunnableContent,
    running: isRunning,
  });
  const headerLabel =
    modality === "text"
      ? getLlmHeaderBadge(status, isRunning, hasOutput)
      : mediaStatus.label;
  const nodeState =
    modality === "text"
      ? getLlmNodeState(status, isRunning, hasOutput)
      : mediaStatus.state;
  usePublishNodeState(id, nodeState);
  // A run stamp stands for the output that run produced. Once the node holds
  // none — its last version deleted, or a batch that selected nothing — the
  // stamp would let a cascade call it fresh and go ahead without it. `error`
  // cannot say whether the output survived, so the stamp has to go.
  //
  // It goes too once the node has nothing to run but still holds output (its
  // prompt cleared): unstamped, that output reads as fresh, as after a reload.
  // Stamped, it went stale whenever a parent re-ran, and a cascade ran the
  // node into "A prompt is required" instead of using what it holds.
  const holdsOutput =
    modality === "text" ? hasOutput : mediaNodeData.media !== null;
  React.useEffect(() => {
    if (!((holdsOutput && hasRunnableContent) || isRunning)) {
      clearFlowRun(id);
    }
  }, [hasRunnableContent, holdsOutput, id, isRunning]);
  const canRun =
    !sandbox &&
    hasRunnableContent &&
    !isRunning &&
    isHistoryHydrated &&
    llmHistory.unreadableReason === null &&
    !isHistorySelecting &&
    blockingError === null &&
    mismatch === null &&
    videoDescriptorError === null &&
    cameraMismatch === null &&
    cameraNotice === null &&
    canvasWriterStatus === "owner" &&
    !mediaBatch.blocksNewRun &&
    !mediaBatch.hasActiveBatch &&
    !runGaugeOver;
  // A text batch selects its newest version when it ends. One reloaded
  // mid-run never ends, and left its versions with nothing selected: no
  // output and no version picker. The owner selects the newest once the
  // history is open, unless a run or a media batch is still open; a media
  // batch chooses its winner when it ends.
  const selectionRepairedRef = React.useRef(false);
  const unselectedHistory =
    llmHistory.history !== null &&
    llmHistory.history.selectedVersionId === null &&
    llmHistory.history.versions.length > 0;
  React.useEffect(() => {
    if (
      mediaBatch.generation.mode !== "legacy" ||
      selectionRepairedRef.current ||
      !isHistoryHydrated ||
      !unselectedHistory ||
      isRunning ||
      canvasWriterStatus !== "owner" ||
      mediaBatch.hasActiveBatch
    ) {
      return;
    }
    selectionRepairedRef.current = true;
    selectNewestVersion().catch(() => {
      // selectNewestVersion reports its own failures via notify.
    });
  }, [
    canvasWriterStatus,
    isHistoryHydrated,
    isRunning,
    mediaBatch.hasActiveBatch,
    mediaBatch.generation.mode,
    selectNewestVersion,
    unselectedHistory,
  ]);
  const handleRun: SequenceRunner = (action) => {
    const legacyText =
      modality === "text" && mediaBatch.generation.modeNow() === "legacy";
    const finish = preparation?.begin(
      legacyText ? "the text model stream" : "the generation request"
    );
    if (finish === null) {
      return Promise.resolve({ ok: false, error: CANVAS_UPDATING });
    }
    if (finish === undefined) {
      return runConfigured(action);
    }
    // A durable runner ends this same activity at the recipe or outbox write.
    // A legacy text stream, or a run refused before dispatch, ends it here.
    return runConfigured(action, finish)
      .then(
        (outcome) => {
          if (!outcome.ok && outcome.error && outcome.error !== ABORTED_ERROR) {
            finish(new Error(outcome.error));
          }
          return outcome;
        },
        (error: unknown) => {
          finish(
            error instanceof Error
              ? error
              : new Error("Could not finish the generation request.")
          );
          throw error;
        }
      )
      .finally(() => finish());
  };
  useRegisterNodeRunner(id, handleRun);
  const runCascadeForNode = useCascadeRun(id, config.notify);
  const cascadeRun = async () => {
    if (missingReference) {
      config.notify(
        `Reconnect, replace, or remove @${missingReference.name} in User.`
      );
      return;
    }
    if (contractPlan?.state === "blocked") {
      config.notify(
        contractPlan.issues.map((issue) => issue.message).join(" ")
      );
      return;
    }
    if (labelIssueMap.size > 0) {
      config.notify([...new Set(labelIssueMap.values())].join(" "));
      return;
    }
    await runCascadeForNode();
  };
  // A tab without the canvas lock only shows the batch it loaded: the progress
  // its ledger records, and no Stop. A batch another device drives shows the
  // same progress (sync spec §10).
  const isCanvasWriter = canvasWriterStatus === "owner";
  const runRow = async (action: SequenceRowAction) => {
    if (
      !isCanvasWriter ||
      sandbox ||
      !isHistoryHydrated ||
      isHistorySelecting
    ) {
      return;
    }
    // Row actions use current upstream values. Starting an
    // upstream generator would create jobs outside the requested rows.
    if (!tryStartCascade({ targetNodeId: id, lockedNodeIds: [id] })) {
      return;
    }
    try {
      const result = await handleRun(action);
      if (!result.ok && result.error !== ABORTED_ERROR) {
        config.notify(result.error ?? "Generation failed.");
      }
    } catch (error) {
      config.notify(
        error instanceof Error ? error.message : "Generation failed."
      );
    } finally {
      endCascade(id);
    }
  };
  const readerProgress =
    (isCanvasWriter && mediaBatch.elsewhere === null) ||
    modality === "text" ||
    mediaBatch.progress === null
      ? undefined
      : mediaBatch.progress;
  const seedIsFixed =
    (modality === "image" && settings.image?.seed !== undefined) ||
    (modality === "video" &&
      settings.video?.seed !== undefined &&
      effectiveCapabilities?.video?.settings.includes("seed") === true);
  const runFooterProps = useLlmRunFooterProps({
    nodeId: id,
    canRun,
    onRun: cascadeRun,
    onStop:
      (!isCanvasWriter &&
        mediaBatch.generation.mode !== "server" &&
        !mediaBatch.generation.canStopSuno) ||
      (modality !== "text" && !isMediaRunning && !mediaBatch.hasActiveBatch)
        ? undefined
        : () => {
            for (const controller of runControllersRef.current) {
              controller.abort();
            }
            if (
              modality === "text" &&
              mediaBatch.generation.mode === "legacy"
            ) {
              return;
            }
            // Another device's batch: a cancel for each of its job ids, and
            // no ledger write (sync spec §10).
            (mediaBatch.elsewhere === null
              ? mediaBatch.stop()
              : mediaBatch.stopElsewhere()
            ).catch(() => undefined);
          },
    running: isMediaRunning || mediaBatch.hasActiveBatch,
    runningLabel: modality === "text" ? "Streaming…" : "Generating…",
  });

  // While a run waits, or another device runs it, the footer says so instead
  // of offering versions.
  const connectionLabel =
    modality === "text"
      ? null
      : mediaBatch.elsewhere?.running === true
        ? RUNNING_ELSEWHERE_LABEL
        : mediaBatch.connection === "ok"
          ? null
          : mediaBatch.connection === "waiting_for_slot"
            ? "Waiting for a free slot"
            : "Reconnecting\u2026";
  const generationLabel = mediaBatch.generation.statusLabel;

  const historyVersions = React.useMemo(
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

  const historyControl =
    llmHistory.history &&
    llmHistory.selectedVersion &&
    historyVersions.length >= 1 ? (
      <VersionPicker
        deleteDisabled={mediaBatch.blocksDeletion}
        deleteDisabledReason={`Stop or dismiss the ${mediaModality} jobs first.`}
        // `isSelecting` is not here: the history hook queues a second select
        // or delete behind the first, and a disabled picker closes its list,
        // which would end the user's run of deletes after the first.
        disabled={isRunning}
        onChange={(versionId) => {
          if (typeof versionId !== "string") {
            return;
          }
          llmHistory.selectVersion(versionId).catch(() => {
            // selectVersion already reports its own failures via notify.
          });
        }}
        onDelete={(versionId) => {
          if (typeof versionId !== "string") {
            return;
          }
          llmHistory.deleteVersion(versionId).catch(() => {
            // deleteVersion already reports its own failures via notify.
          });
        }}
        value={llmHistory.selectedVersion.id}
        versions={historyVersions}
      />
    ) : undefined;
  const canRecoverImage =
    modality === "image" && isCanvasWriter && !sandbox && unselectedHistory;
  const historyLeading =
    modality === "image" ? (
      <>
        {historyControl}
        <AnimatePresence initial={false}>
          {canRecoverImage ? (
            <ExpandBlock key="recover">
              <Node.Action
                disabled={isRunning || mediaBatch.hasActiveBatch}
                onClick={() => {
                  selectNewestVersion().catch(() => undefined);
                }}
                shape="text"
              >
                Select latest result
              </Node.Action>
            </ExpandBlock>
          ) : null}
        </AnimatePresence>
      </>
    ) : (
      historyControl
    );
  const videoInputs = describeVideoInputs(
    operationProjection?.operations.length === 1 ||
      referenceMode ||
      selectsImageVariant
      ? displayedOperation
      : undefined,
    contractPlan?.assignments ?? []
  );
  const hasLastFrame = plannedRoles?.some((use) => use.role === "lastFrame");
  const connectionCountLabel = `${inputWiredCount} ${inputWiredCount === 1 ? "connection" : "connections"}`;
  const inputImageCount = contractInventory.connections.reduce(
    (count, row) =>
      row.intent.kind !== "excluded" && row.datatype === "image"
        ? count + row.values.length
        : count,
    0
  );
  const emptyInputHint =
    sequence?.kind === "pair"
      ? "Each pair supplies its first and last frame."
      : (videoInputs?.emptyHint ??
        "Wire any upstream outputs — data, text, or images.");
  const nameSourceText = [
    resolvedSystemPrompt ?? systemPrompt,
    resolvedPrompt.text,
  ]
    .filter((part) => part.trim() !== "")
    .join("\n");
  const hasNameSource =
    nameSourceText.trim() !== "" || hasOutput || inputWiredCount > 0;

  const sequenceRows = connectedSequence ? (
    <GeneratorSequenceRows
      currentDisabled={Boolean(
        blockingError || !operationProjection || missingSharedImageInput
      )}
      disabled={
        promptOverride ||
        !isCanvasWriter ||
        sandbox ||
        runFooterProps.isRunning ||
        !isHistoryHydrated ||
        isHistorySelecting ||
        mediaBatch.blocksNewRun ||
        mediaBatch.hasActiveBatch ||
        llmHistory.unreadableReason !== null
      }
      history={llmHistory.history}
      onPairPrompt={(key, value) =>
        history.record(
          "Edit pair prompt",
          () =>
            reactFlow.updateNodeData(id, (node) => {
              const current = node.data.sequencePairPrompts;
              const next = { ...(isRecord(current) ? current : {}) };
              if (value) {
                next[key] = value;
              } else {
                Reflect.deleteProperty(next, key);
              }
              return { sequencePairPrompts: next };
            }),
          {
            scope: fieldScope(id, ["sequencePairPrompts"]),
            coalesceKey: `${id}:pair-prompt:${key}`,
            flush: false,
          }
        )
      }
      onRun={runRow}
      runCount={runCount}
      sequence={connectedSequence}
      sharedPrompt={sharedUserPrompt}
    />
  ) : null;

  const settingsSection = (
    <LlmSettingsSection
      capabilities={effectiveCapabilities}
      disabled={isRunning || writerStatus !== "owner"}
      durationFromCamera={cameraPath?.duration}
      hasLastFrame={hasLastFrame}
      modality={modality}
      modelRef={modality === "audio" ? effectiveModel : undefined}
      onChange={(next, chosen) => {
        if (isSuno) {
          const key = isSunoMusic ? "sunoMusicSettings" : "sunoSoundsSettings";
          history.record(
            "Change settings",
            () =>
              reactFlow.updateNodeData(id, {
                [key]: (isSunoMusic ? next.sunoMusic : next.sunoSounds) ?? {},
              }),
            { scope: fieldScope(id, [key]), coalesceKey: `${id}:${key}` }
          );
          return;
        }
        const {
          sunoMusic: _music,
          sunoSounds: _sounds,
          ...legacySettings
        } = next;
        history.record(
          "Change settings",
          () =>
            reactFlow.updateNodeData(
              id,
              updateSettingIntent(
                settingIntent,
                settings,
                legacySettings,
                chosen
              )
            ),
          {
            scope: fieldScope(id, ["settings", "settingIntent"]),
            coalesceKey: `${id}:settings`,
          }
        );
      }}
      onOpenChange={setSettingsOpen}
      open={data.settingsOpen === true}
      operation={displayedOperation}
      settings={settings}
      stopNotice={
        isKie && (modality === "image" || modality === "video")
          ? "Stop ends the run in Muse. Kie may still finish a submitted task and charge credits."
          : undefined
      }
    />
  );

  const layout = data.cardLayout === "wide" ? "wide" : "compact";
  const batchRef = useBatchHandleBounds(
    id,
    config.sequence === true && layout === "wide"
  );
  const reduced = useMotionReduced();
  const columnMotion = {
    layout: layout === "wide" && !reduced ? "position" : false,
    layoutDependency: Boolean(connectedSequence),
    transition: MOTION_SPRING.settle,
  } satisfies MotionProps;
  const card = (
    <Node
      className={config.sequence ? "w-full" : "w-96"}
      lifted={dragging}
      state={nodeState}
    >
      <Node.Header>
        <Node.Status hint={helpText} label={headerLabel} />
        <Node.Title
          {...titleNaming}
          nameAction={
            hasNameSource ? (
              <NodeNameSparkle
                canName={hasNameSource}
                disabledReason={
                  sandbox ? "AI naming is disabled in this demo." : undefined
                }
                hasSource
                isPending={naming.isNaming}
                nodeId={id}
                onRequest={() => naming.requestName({ text: nameSourceText })}
              />
            ) : null
          }
        />
        <Node.HeaderActions>
          {config.sequence && (
            <Node.LayoutToggle
              disabled={!isCanvasWriter}
              layout={layout}
              onLayoutChange={(cardLayout) =>
                history.record(
                  "Change generator layout",
                  () => reactFlow.updateNodeData(id, { cardLayout }),
                  { scope: fieldScope(id, ["cardLayout"]) }
                )
              }
            />
          )}
          <NodeCloseButton />
        </Node.HeaderActions>
      </Node.Header>
      <div
        className={cn(
          "@min-[40rem]/node-card:grid @min-[40rem]/node-card:grid-cols-2 @min-[40rem]/node-card:[reading-flow:grid-columns]",
          connectedSequence
            ? "@min-[40rem]/node-card:grid-rows-[max-content_max-content_1fr] @min-[40rem]/node-card:[grid-template-areas:'inputs_batch'_'settings_batch'_'prompts_batch']"
            : "@min-[40rem]/node-card:[grid-template-areas:'inputs_settings'_'prompts_batch']"
        )}
      >
        <div className="min-w-0 [grid-area:inputs]">
          <Node.Section className="nodrag nopan">
            <Node.Row
              binding={modelDriven ? "wired" : "inline"}
              handleId={handles.model}
              isConnectable={!modelDriven}
              label="Model"
              shape="circle"
              socketState={socketStateForRow({
                isRunning,
                isWired: modelDriven,
              })}
              subtype="text"
              wiredValue={modelDriven ? (resolvedModel ?? model) : undefined}
            >
              <Popover
                onOpenChange={setIsModelPickerOpen}
                open={isModelPickerOpen}
              >
                <PopoverTrigger asChild>
                  <button
                    className="flex h-(--node-row-line) w-full items-center justify-between gap-2 rounded-field border border-input/80 px-3 font-mono text-sm"
                    title={model}
                    type="button"
                  >
                    <span className="truncate">
                      {modelButtonLabel(model, catalog.models)}
                    </span>
                    <ChevronsUpDown className="size-4 shrink-0 opacity-60" />
                  </button>
                </PopoverTrigger>
                <PopoverContent
                  align="start"
                  className="w-[min(420px,calc(100vw-1rem))] p-0"
                  collisionPadding={8}
                >
                  <ModelPicker
                    allowedModalities={[config.modality]}
                    availableHosts={pickerHosts}
                    filters={modelFilters}
                    isLoading={catalog.isLoading}
                    isStale={catalog.isStale}
                    models={pickerModels}
                    onFiltersChange={setModelFilters}
                    onSortChange={setModelSort}
                    onValueChange={(value) => {
                      const latest = reactFlow.getNode(id)?.data;
                      const key = audioDirectionKey(value);
                      const preserved =
                        latest && modality === "audio"
                          ? migrateSunoDrafts(latest)
                          : {};
                      const blankDirection =
                        modality === "audio" &&
                        key !== "userPrompt" &&
                        latest?.[key] === undefined &&
                        !Object.hasOwn(preserved, key)
                          ? { [key]: "" }
                          : {};
                      const imageSettings =
                        latest && modality === "image"
                          ? clearNanoBananaBackground(latest, value)
                          : null;
                      history.record(
                        "Change model",
                        () =>
                          reactFlow.updateNodeData(id, {
                            ...preserved,
                            ...blankDirection,
                            ...imageSettings,
                            modelRef: value,
                            model: undefined,
                          }),
                        {
                          scope: fieldScope(id, [
                            "modelRef",
                            "model",
                            ...Object.keys(imageSettings ?? {}),
                          ]),
                        }
                      );
                      setIsModelPickerOpen(false);
                    }}
                    rowState={(candidate) =>
                      samplesOnly
                        ? { disabled: true, reason: "No AI provider connected" }
                        : pickerRowState(
                            candidate,
                            hasImageInput,
                            config.modality,
                            cameraWired
                          )
                    }
                    sort={modelSort}
                    value={model}
                  />
                </PopoverContent>
              </Popover>
            </Node.Row>
            <AnimatePresence initial={false}>
              {videoInputs ? (
                <ExpandBlock containerClassName="-mt-3.5" key="video-operation">
                  <p className="pt-3.5 font-mono text-meta text-muted-foreground">
                    {videoInputs.label}
                  </p>
                </ExpandBlock>
              ) : null}
            </AnimatePresence>
            {runVariant === undefined ? null : (
              <p
                className="mt-1.5 truncate font-mono text-meta text-muted-foreground"
                data-slot="llm-run-variant"
              >
                {runVariant.endpoint === undefined
                  ? runVariant.operation
                  : `${runVariant.operation} · ${runVariant.endpoint}`}
              </p>
            )}
          </Node.Section>

          <AnimatePresence initial={false}>
            {contractErrors.length > 0 ? (
              <ExpandBlock key="contract-issues">
                <Node.Section>
                  <Node.StatusPanel tone="danger">
                    {contractErrors.join(" ")}
                    <AnimatePresence initial={false}>
                      {canResetKieImageSettings ? (
                        <ExpandBlock key="kie-reset-guidance">
                          <p>Choose Reset image settings in Settings.</p>
                        </ExpandBlock>
                      ) : null}
                      {canResetKieImageSettings &&
                      data.settingsOpen !== true ? (
                        <ExpandBlock
                          className="pt-1"
                          key="kie-open-settings"
                          reveal="whole"
                        >
                          <Node.Action
                            onClick={() => setSettingsOpen(true)}
                            shape="text"
                            tone="inherit"
                          >
                            Open Settings
                          </Node.Action>
                        </ExpandBlock>
                      ) : null}
                    </AnimatePresence>
                  </Node.StatusPanel>
                </Node.Section>
              </ExpandBlock>
            ) : null}
          </AnimatePresence>
          <AnimatePresence initial={false}>
            {contractPlan?.warnings.length ? (
              <ExpandBlock key="contract-warnings">
                <Node.Section className="pt-0">
                  <Node.StatusPanel tone="warning">
                    {contractPlan.warnings
                      .map((issue) => issue.message)
                      .join(" ")}
                  </Node.StatusPanel>
                </Node.Section>
              </ExpandBlock>
            ) : null}
          </AnimatePresence>
          <AnimatePresence initial={false}>
            {blockingError ? (
              <ExpandBlock key="model-error">
                <Node.Section className="pt-0">
                  <Node.StatusPanel tone={samplesOnly ? "warning" : "danger"}>
                    {blockingError}
                    <ModelRefreshAction
                      output={config.modality}
                      show={Boolean(accessIssue)}
                    />
                  </Node.StatusPanel>
                </Node.Section>
              </ExpandBlock>
            ) : null}
          </AnimatePresence>
          {llmHistory.unreadableReason === null ? null : (
            <Node.Section className="pt-0">
              <UnreadableHistoryPanel
                onStartNew={llmHistory.startNewHistory}
                reason={llmHistory.unreadableReason}
              />
            </Node.Section>
          )}

          {mismatch === null ? null : (
            <Node.Section className="pt-0">
              <Node.StatusPanel tone="danger">
                {mismatch.message}
                <span className="mt-1 flex gap-2">
                  <Node.Action
                    onClick={() => setIsModelPickerOpen(true)}
                    shape="text"
                    tone="inherit"
                  >
                    Pick a compatible model
                  </Node.Action>
                  <Node.Action
                    onClick={detachImageWires}
                    shape="text"
                    tone="inherit"
                  >
                    Detach image
                  </Node.Action>
                </span>
              </Node.StatusPanel>
            </Node.Section>
          )}

          {cameraMismatch === null ? null : (
            <Node.Section className="pt-0">
              <Node.StatusPanel tone="danger">
                {cameraMismatch.message}
                <span className="mt-1 flex gap-2">
                  <Node.Action
                    onClick={() => setIsModelPickerOpen(true)}
                    shape="text"
                    tone="inherit"
                  >
                    Pick a camera model
                  </Node.Action>
                  <Node.Action
                    onClick={detachCameraWire}
                    shape="text"
                    tone="inherit"
                  >
                    Detach camera path
                  </Node.Action>
                </span>
              </Node.StatusPanel>
            </Node.Section>
          )}

          {cameraNotice === null ? null : (
            <Node.Section className="pt-0">
              <Node.StatusPanel tone="danger">{cameraNotice}</Node.StatusPanel>
            </Node.Section>
          )}

          {cameraWordsNotice === null ? null : (
            <Node.Section className="pt-0">
              <Node.StatusPanel tone="warning">
                {cameraWordsNotice}
              </Node.StatusPanel>
            </Node.Section>
          )}

          {videoDescriptorError === null ? null : (
            <Node.Section className="pt-0">
              <Node.StatusPanel tone="danger">
                {videoDescriptorError}
              </Node.StatusPanel>
            </Node.Section>
          )}

          {excess.dropped.length === 0 || mismatch !== null ? null : (
            <Node.Section className="pt-0">
              <Node.StatusPanel tone="warning">
                {`Not sent: ${excess.dropped
                  .map((input) =>
                    formatInputLabel(input.inputIndex, input.sourceLabel)
                  )
                  .join(", ")}`}
              </Node.StatusPanel>
            </Node.Section>
          )}

          {mediaBatch.catalogUnavailable ? (
            <Node.Section className="pt-0">
              <Node.StatusPanel tone="warning">
                The model catalog is unavailable. The wiring is fine — reload
                the page when it is back to resume the run.
              </Node.StatusPanel>
            </Node.Section>
          ) : null}

          {modality !== "text" && mediaBatch.error !== null ? (
            <Node.Section className="pt-0">
              <Node.StatusPanel tone="danger">
                {mediaBatch.error}
                <span className="mt-1 flex gap-2">
                  <Node.Action
                    onClick={mediaBatch.dismissError}
                    shape="text"
                    tone="inherit"
                  >
                    Dismiss
                  </Node.Action>
                </span>
              </Node.StatusPanel>
            </Node.Section>
          ) : null}

          {mediaBatch.stopError !== null ? (
            <Node.Section className="pt-0">
              <Node.StatusPanel tone="danger">
                {mediaBatch.stopError}
              </Node.StatusPanel>
            </Node.Section>
          ) : null}

          {mediaBatch.elsewhere?.canTakeOver === true ? (
            <Node.Section className="pt-0">
              <TakeOverPanel
                onTakeOver={mediaBatch.takeOver}
                running={mediaBatch.elsewhere.running}
              />
            </Node.Section>
          ) : null}

          {mediaBatch.observers.map((observer) => (
            <Node.Section className="pt-0" key={observer.jobId}>
              <Node.StatusPanel tone="warning">
                {observer.diagnostic === "suno_submission_unknown"
                  ? "Kie may have accepted this request and charged credits. Muse has no task ID to check."
                  : observer.diagnostic === "suno_result_expired"
                    ? "The missing Suno files have expired."
                    : observer.diagnostic === "suno_partial_result"
                      ? "Some audio takes are unavailable."
                      : `${mediaKindTitle} job ${observer.issue.replaceAll("_", " ")}`}
                <span className="mt-1 flex gap-2">
                  {observer.canRetryResult ? (
                    <Node.Action
                      onClick={() =>
                        mediaBatch
                          .retryResult(observer.jobId)
                          .catch(() => undefined)
                      }
                      shape="text"
                      tone="inherit"
                    >
                      Retry result
                    </Node.Action>
                  ) : null}
                  {observer.canCheckAgain ? (
                    <Node.Action
                      onClick={() =>
                        mediaBatch
                          .checkAgain(observer.jobId)
                          .catch(() => undefined)
                      }
                      shape="text"
                      tone="inherit"
                    >
                      Check again
                    </Node.Action>
                  ) : null}
                  {observer.canDismiss ? (
                    <Node.Action
                      onClick={() =>
                        mediaBatch
                          .dismiss(observer.jobId)
                          .catch(() => undefined)
                      }
                      shape="text"
                      tone="inherit"
                    >
                      Dismiss
                    </Node.Action>
                  ) : null}
                </span>
              </Node.StatusPanel>
            </Node.Section>
          ))}

          {mediaBatch.warnings.length > 0 ? (
            <Node.Section className="pt-0">
              <Node.StatusPanel tone="warning">
                {mediaBatch.warnings
                  .map((warning) => `${warning.feature} ignored by this model`)
                  .join(" · ")}
              </Node.StatusPanel>
            </Node.Section>
          ) : null}

          <Node.Section>
            <Node.Row
              binding="fanin"
              faninHeaderAction={
                offersLabeled ? (
                  <LabeledSwitch
                    checked={labeledOn}
                    disabled={isRunning || writerStatus !== "owner"}
                    onCheckedChange={setLabeledReferences}
                    previews={labeledPreviews}
                  />
                ) : undefined
              }
              faninInputs={inputRoster}
              faninLocked={isRunning || writerStatus !== "owner"}
              faninSummary={
                sequence?.kind === "pair"
                  ? `${sequence.rows.length} frame ${sequence.rows.length === 1 ? "pair" : "pairs"}`
                  : ((modality === "audio"
                      ? connectionCountLabel
                      : selectsImageVariant && videoInputs
                        ? `${videoInputs.label} · ${videoInputs.summary}`
                        : videoInputs?.summary) ??
                    (contractPlan
                      ? `${connectionCountLabel} · ${inputImageCount} ${inputImageCount === 1 ? "image" : "images"}`
                      : undefined))
              }
              handleId={handles.input}
              label="Inputs"
              onFaninDetach={detachInputWire}
              onFaninReorder={reorderInputWire}
              shape="hexagon"
              socketState={socketStateForRow({
                isRunning,
                isWired: inputWiredCount > 0,
              })}
              subtype="polymorphic"
              wiredCount={inputWiredCount}
            />
            <AnimatePresence initial={false}>
              {inputRoster.length === 0 && missingInputs.length === 0 && (
                <ExpandBlock containerClassName="-mt-3.5" key="input-hint">
                  <p className="pt-1.5 text-muted-foreground text-xs">
                    {emptyInputHint}
                  </p>
                </ExpandBlock>
              )}
            </AnimatePresence>
            <AnimatePresence initial={false}>
              {runGauge ? (
                // The section's gap is inside the moving block (`pt-3.5` on its
                // child, taken back here), so it opens from nothing.
                <ExpandBlock containerClassName="-mt-3.5" key="run-gauge">
                  <div className="pt-3.5">
                    <Node.RunGauge
                      countText={`${runGauge.pictures} of ${runGauge.maxPictures} pictures`}
                      max={runGauge.maxBytes}
                      over={runGaugeOver}
                      {...(runGauge.pending > 0
                        ? { pendingText: `${runGauge.pending} still to come` }
                        : {})}
                      {...(runGaugeWhy === undefined
                        ? {}
                        : { reason: runGaugeWhy })}
                      sizeText={formatGaugeSize(
                        runGauge.bytes,
                        runGauge.maxBytes
                      )}
                      value={runGauge.bytes}
                    />
                  </div>
                </ExpandBlock>
              ) : null}
            </AnimatePresence>
            <AnimatePresence initial={false}>
              {keyframeClipSeconds !== undefined &&
              keyframeStripItems.length > 0 ? (
                // The section's gap moves with the strip, as the gauge's does.
                <ExpandBlock containerClassName="-mt-3.5" key="keyframe-strip">
                  <div className="pt-3.5">
                    <KeyframeStrip
                      disabled={isRunning || writerStatus !== "owner"}
                      durationSeconds={keyframeClipSeconds}
                      items={keyframeStripItems}
                      onGestureEnd={endKeyframeDrag}
                      onMove={moveKeyframe}
                    />
                  </div>
                </ExpandBlock>
              ) : null}
            </AnimatePresence>
          </Node.Section>
        </div>
        {config.sequence && (
          <motion.div
            {...columnMotion}
            className="min-w-0 [grid-area:settings]"
          >
            {settingsSection}
          </motion.div>
        )}
        <motion.div {...columnMotion} className="min-w-0 [grid-area:prompts]">
          <Node.Section>
            <Node.SectionTitle>Prompts</Node.SectionTitle>
            <Node.Row
              binding="inline"
              handleId={handles.system}
              isConnectable={!systemDriven}
              label="Context"
              shape="circle"
              socketState={socketStateForRow({
                isRunning,
                isWired: systemDriven,
              })}
              subtype="text"
            >
              <ExpandableTextarea
                autoGrow
                binding={systemBinding}
                className={cn("nowheel", systemDriven && WIRED_TEXTAREA_CLASS)}
                label="Context"
                onEditorReady={(editor) => {
                  contextPromptElement.current = editor.view.dom;
                }}
                onValueChange={(next) => {
                  history.record(
                    "Edit prompt",
                    () => reactFlow.updateNodeData(id, { systemPrompt: next }),
                    {
                      scope: fieldScope(id, ["systemPrompt"]),
                      coalesceKey: `${id}:systemPrompt`,
                      flush: false,
                    }
                  );
                }}
                placeholder="Optional: role, style, framing"
                readOnly={systemDriven}
                value={
                  systemDriven ? (resolvedSystemPrompt ?? "") : systemPrompt
                }
              />
              <PromptRecoveryNotice
                field="context"
                focusPrompt={focusContextPrompt}
                nodeId={id}
              />
            </Node.Row>
            <Node.Row
              binding="inline"
              handleId={handles.user}
              isConnectable={!userDriven}
              label={directionLabel}
              {...DATATYPE_SOCKETS.markdown}
              socketState={socketStateForRow({
                isRunning,
                isWired: userDriven,
              })}
            >
              <ExpandableTextarea
                autoGrow
                binding={userBinding}
                className={cn("nowheel", userDriven && WIRED_TEXTAREA_CLASS)}
                key={
                  isSuno && userDriven ? `wired:${directionKey}` : directionKey
                }
                label={directionLabel}
                onEditorReady={(editor) => {
                  userPromptElement.current = editor.view.dom;
                }}
                onValueChange={(next) => {
                  history.record(
                    "Edit prompt",
                    () =>
                      reactFlow.updateNodeData(id, { [directionKey]: next }),
                    {
                      scope: fieldScope(id, [directionKey]),
                      coalesceKey: `${id}:${directionKey}`,
                      flush: false,
                    }
                  );
                }}
                placeholder={
                  isSunoMusic
                    ? "Describe the musical direction"
                    : isSuno
                      ? "Describe the sound effect"
                      : (videoInputs?.userPlaceholder ??
                        "Ask the model, or wire an input")
                }
                readOnly={userDriven}
                referenceMentions={
                  !userDriven && (referenceMode || missingReference)
                    ? referenceInputs
                    : undefined
                }
                value={sharedUserPrompt}
              />
              {directionKey === "userPrompt" && (
                <PromptRecoveryNotice
                  field="user"
                  focusPrompt={focusUserPrompt}
                  nodeId={id}
                />
              )}
              {promptOverride && (
                <p className="mt-1.5 text-meta text-muted-foreground">
                  Run uses the User prompt.{" "}
                  {userDriven
                    ? "Disconnect User and clear any typed prompt"
                    : "Clear User"}{" "}
                  to run the connected sequence.
                </p>
              )}
            </Node.Row>
            <AnimatePresence initial={false}>
              {sequence && !operationProjection && hasLoadedCatalog && (
                <ExpandBlock key="sequence-unsupported">
                  <Node.StatusPanel tone="warning">
                    Choose a model with a reviewed operation for sequence
                    generation.
                  </Node.StatusPanel>
                </ExpandBlock>
              )}
            </AnimatePresence>
            <AnimatePresence initial={false}>
              {missingReference ? (
                <ExpandBlock
                  containerClassName="-mt-3.5"
                  key="missing-reference"
                >
                  <div className="pt-3.5">
                    <Node.StatusPanel tone="warning">
                      <output className="block">
                        {referenceMode
                          ? `Reconnect, replace, or remove @${missingReference.name} in User.`
                          : `Remove @${missingReference.name} or select a reference-video model.`}
                      </output>
                      <AnimatePresence initial={false}>
                        {referenceInputs.canReconnect(missingReference) ? (
                          <ExpandBlock key="reconnect-wire">
                            <div className="pt-1.5">
                              <Node.Action
                                onClick={() =>
                                  referenceInputs.onReconnect(missingReference)
                                }
                                shape="text"
                                tone="inherit"
                              >
                                Reconnect @{missingReference.name}
                              </Node.Action>
                            </div>
                          </ExpandBlock>
                        ) : null}
                      </AnimatePresence>
                    </Node.StatusPanel>
                  </div>
                </ExpandBlock>
              ) : null}
            </AnimatePresence>
          </Node.Section>
        </motion.div>
        <motion.div
          {...columnMotion}
          className="flex min-w-0 flex-col border-glass-inset-border @min-[40rem]/node-card:border-l [grid-area:batch] [reading-flow:flex-visual]"
        >
          <Node.Section>
            <Node.OutputRow
              {...outSocket}
              handleId={handles.out}
              label={
                modality === "text"
                  ? "Answer"
                  : modality === "audio"
                    ? "Audio"
                    : "Result"
              }
              socketState={socketStateForRow({
                isRunning,
                isWired: outWiredCount > 0,
              })}
            />
            {modality === "audio" && llmHistory.selectedVersion?.audioTakes && (
              <LlmAudioTakes
                choices={data.audioTakeChoices}
                onSelect={(versionId, trackId) => {
                  if (writerStatus !== "owner" || sandbox) {
                    return;
                  }
                  const stored = reactFlow.getNode(id)?.data.audioTakeChoices;
                  const audioTakeChoices = {
                    ...(isRecord(stored) ? stored : {}),
                    [versionId]: trackId,
                  };
                  history.record(
                    "Choose audio take",
                    () =>
                      reactFlow.updateNodeData(id, {
                        audioTakeChoices,
                        media:
                          effectiveLlmVersionMedia(
                            llmHistory.selectedVersion,
                            audioTakeChoices
                          ) ?? null,
                      }),
                    { scope: fieldScope(id, ["audioTakeChoices"]) }
                  );
                }}
                readOnly={writerStatus !== "owner" || sandbox}
                takes={llmHistory.selectedVersion.audioTakes}
                versionId={llmHistory.selectedVersion.id}
              />
            )}
            {config.sequence && modality === "video" && (
              <SequenceClipOutput
                data={data}
                history={llmHistory.history}
                nodeId={id}
                pairs={sequence?.pairs}
                readOnly={!isCanvasWriter || sandbox}
              />
            )}
          </Node.Section>

          {modality === "audio" ? (
            <Node.Section className="pt-0 text-muted-foreground text-xs">
              {routingPromptLength({
                modelRef: effectiveModel,
                outputModality: "audio",
                connections: contractInventory.connections,
                user: effectiveUserPrompt,
                context: systemDriven
                  ? (resolvedSystemPrompt ?? "")
                  : systemPrompt,
                settings: [],
              })}{" "}
              /{" "}
              {displayedOperation?.textPolicy.kind === "prompt"
                ? (displayedOperation.textPolicy.maxLength ?? 450)
                : 450}{" "}
              composed characters
            </Node.Section>
          ) : null}
          {!config.sequence && settingsSection}

          <GenerationStatusRow
            label={generationLabel}
            onAcknowledge={mediaBatch.generation.acknowledgeUncertain}
          />
          {mediaBatch.generation.sunoInFlight && (
            <Node.Section className="pt-0 text-muted-foreground text-xs">
              Stop ends the run in Muse. Kie may still charge for a submitted
              task.
            </Node.Section>
          )}
          <div className="@min-[40rem]/node-card:order-first" ref={batchRef}>
            <AnimatePresence initial={false}>
              {connectedSequence && (
                <ExpandBlock key="generator-sequence" reveal="whole">
                  {sequenceRows}
                </ExpandBlock>
              )}
            </AnimatePresence>
          </div>
        </motion.div>
      </div>
      {config.renderRunFooter?.(id, setFooterState) ?? (
        <Node.RunFooter
          {...runFooterProps}
          disabledReason={
            sandbox
              ? undefined
              : [
                  ...missingInputs,
                  ...musicIssues.map(({ message }) => message),
                ].join(" ")
          }
          runLabel={
            sequence
              ? `Run all ${sequence.rows.length} ${sequence.kind === "prompt" ? "prompt" : "pair"}${sequence.rows.length === 1 ? "" : "s"}`
              : promptOverride
                ? "Run User prompt"
                : undefined
          }
          {...(readerProgress === undefined
            ? {}
            : { runProgress: readerProgress })}
          leading={
            sandbox ? (
              <span className="text-muted-foreground text-xs">
                Runs are disabled in this demo.
              </span>
            ) : generationLabel !== null || connectionLabel === null ? (
              isRunning && generationLabel !== null ? undefined : (
                historyLeading
              )
            ) : (
              <span
                className="text-muted-foreground text-xs"
                data-slot="llm-connection"
              >
                {connectionLabel}
              </span>
            )
          }
          onRunCountChange={
            isSuno
              ? undefined
              : (next) =>
                  history.record(
                    "Change run count",
                    () => reactFlow.updateNodeData(id, { runCount: next }),
                    {
                      coalesceKey: `${id}:runCount`,
                      scope: fieldScope(id, ["runCount"]),
                    }
                  )
          }
          runCount={isSuno ? 1 : runCount}
          runCountMax={LLM_RUN_COUNT_MAX}
          runCountMin={LLM_RUN_COUNT_MIN}
          {...(seedIsFixed && runCount > 1
            ? { runCountHint: "Fixed seed — runs may be identical" }
            : {})}
        />
      )}
    </Node>
  );
  return config.sequence ? (
    <Node.Layout
      className="[--node-compact-width:24rem] [--node-wide-width:42rem]"
      layout={layout}
    >
      {card}
    </Node.Layout>
  ) : (
    card
  );
}

function InspectableLlmNode(props: LlmNodeProps) {
  const writer = useLeaseStatus() === "owner";
  return writer ? <LlmNodeComponent {...props} /> : <SavedLlmNode {...props} />;
}

function LlmNodeView(props: LlmNodeProps) {
  return props.config.onInspectSavedMedia ? (
    <InspectableLlmNode {...props} />
  ) : (
    <LlmNodeComponent {...props} />
  );
}

export const LlmNode = React.memo(
  LlmNodeView,
  (prev, next) =>
    prev.id === next.id &&
    prev.data === next.data &&
    prev.dragging === next.dragging &&
    prev.config === next.config
);
