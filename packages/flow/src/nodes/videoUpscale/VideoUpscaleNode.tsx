import { useStore as useNanoStore } from "@nanostores/react";
import { llmMockEnabled, Node, VersionPicker } from "@splayflo/uikit";
import { MAX_REQUEST_BODY_BYTES } from "@splayflo/wire";
import {
  useNodeConnections,
  useNodesData,
  useReactFlow,
  useStore,
} from "@xyflow/react";
import * as React from "react";
import { flushSync } from "react-dom";
import { useCanvasHistory } from "@/canvasHistory/CanvasHistoryContext";
import { fieldScope } from "@/canvasHistory/scopePresets";
import { NodeCloseButton } from "@/editor/components/NodeCloseButton/NodeCloseButton";
import { useFlowCanvasId } from "@/editor/FlowCanvasContext";
import { useCanvasWriterStatus } from "@/editor/FlowPersistenceContext";
import {
  READ_ONLY_CANVAS_ERROR,
  RUNNING_ELSEWHERE_LABEL,
  VIDEO_BATCH_OPEN_ERROR,
  VIDEO_JOB_NEEDS_ATTENTION_ERROR,
} from "@/nodes/llm/constants";
import { getMediaNodeState } from "@/nodes/llm/getMediaNodeState";
import { modelAccessIssue } from "@/nodes/llm/modelAccessIssue";
import { useLlmHistory } from "@/nodes/llm/useLlmHistory/useLlmHistory";
import { useMediaJobBatch } from "@/nodes/llm/useMediaJobBatch/useMediaJobBatch";
import { versionDetailsFor } from "@/nodes/llm/versionDetailsFor";
import { videoVersionOptions } from "@/nodes/llm/videoVersionOptions";
import { useFlowStorage } from "@/storage/FlowStorageContext";
import { $flowLlmCompletions } from "@/stores/flowLlmCompletions";
import { ABORTED_ERROR, type NodeRunOutcome } from "@/stores/flowNodeRunners";
import { $flowRuns } from "@/stores/flowRuns";
import { $modelCatalog } from "@/stores/modelCatalog";
import { isRecord } from "@/utils/isRecord";
import { pickRecordKeys } from "@/utils/pickRecordKeys";
import { shallowEqualRecords } from "@/utils/shallowEqualRecords";
import { useNodeName } from "@/utils/useNodeName/useNodeName";
import { usePublishNodeState } from "@/utils/usePublishNodeState/usePublishNodeState";
import { useRegisterNodeRunner } from "@/utils/useRegisterNodeRunner/useRegisterNodeRunner";
import { useStoreSlice } from "@/utils/useStoreSlice/useStoreSlice";
import { mergeNodeDataPatch } from "@/utils/useUpdateNodeData/mergeNodeDataPatch";
import { useUpdateNodeData } from "@/utils/useUpdateNodeData/useUpdateNodeData";
import { buildUpscaleSubmit } from "./buildUpscaleSubmit";

import {
  LARGE_OUTPUT_RESOLUTIONS,
  RUNNING_PHASES,
  UPSCALE_MESSAGES,
  UPSCALE_MODELS,
  UPSCALE_SETTING_NAMES,
  VIDEO_UPSCALE_KIND,
} from "./constants";
import { describeUpscaleSource } from "./describeUpscaleSource";
import { estimateGeminiUpscaleCost } from "./estimateGeminiUpscaleCost";
import { estimateUpscaleCost } from "./estimateUpscaleCost";
import { findUpscaleOperation } from "./findUpscaleOperation";
import { formatUpscaleCost } from "./formatUpscaleCost";
import { mergeUpscaleSettings } from "./mergeUpscaleSettings";
import { planUpscaleRender } from "./planUpscaleRender";
import { readVideoUpscaleData } from "./readVideoUpscaleData";
import { toVideoRef } from "./toVideoRef";
import type {
  VideoMediaRef,
  VideoUpscaleNodeConfig,
  VideoUpscaleSettings,
} from "./types";
import { NOT_A_NUMBER_MESSAGE } from "./UpscaleNumberField";
import { upscaleStatus } from "./upscaleStatus";

import { upscaleVersionMatches } from "./upscaleVersionMatches";
import { VideoUpscaleCard } from "./VideoUpscaleCard";

type Wire = { source: string; sourceHandle: string | null };
const sameWire = (a: Wire | null, b: Wire | null) =>
  a === b ||
  (a !== null &&
    b !== null &&
    a.source === b.source &&
    a.sourceHandle === b.sourceHandle);

export function VideoUpscaleNode({
  id,
  data,
  dragging,
  config,
}: {
  id: string;
  data: Record<string, unknown>;
  dragging: boolean;
  config: VideoUpscaleNodeConfig;
}) {
  const reactFlow = useReactFlow();
  const updateData = useUpdateNodeData(id, mergeNodeDataPatch);
  const history = useCanvasHistory();
  const writerStatus = useCanvasWriterStatus();
  const { media } = useFlowStorage();
  const canvasId = useFlowCanvasId();
  const catalog = useNanoStore($modelCatalog);
  const { readVideoFrameRate } = config;

  // The one wire into the input, and the video it carries now.
  const wire = useStore((store) => {
    const edge = store.edges.find(
      (item) => item.target === id && item.targetHandle === config.inHandle
    );
    return edge === undefined
      ? null
      : { source: edge.source, sourceHandle: edge.sourceHandle ?? null };
  }, sameWire);
  const sourceIds = React.useMemo(
    () => (wire === null ? [] : [wire.source]),
    [wire]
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
  const sourceNode = sourceNodes[0];
  const payload =
    wire !== null && sourceNode !== undefined && isRecord(sourceNode.data)
      ? config.resolveSourcePayload(
          { id: sourceNode.id, data: sourceNode.data },
          wire.sourceHandle,
          runs,
          completions
        )
      : undefined;
  const source = toVideoRef(payload);
  // Something arrives on the wire, but not one video: a collection.
  const sourceIsCollection =
    payload !== undefined && payload !== null && source === null;
  const outWired =
    useNodeConnections({ handleType: "source", handleId: config.outHandle })
      .length > 0;

  // The source's frame rate, read from its file for display only.
  const sourceAssetId = source?.assetId ?? null;
  const [sourceFps, setSourceFps] = React.useState<{
    assetId: string;
    fps: number | null;
  } | null>(null);
  React.useEffect(() => {
    if (sourceAssetId === null) {
      return;
    }
    let canceled = false;
    media
      .get(sourceAssetId)
      .then((blob) => (blob === undefined ? null : readVideoFrameRate(blob)))
      .catch(() => null)
      .then((fps) => {
        if (!canceled) {
          setSourceFps({ assetId: sourceAssetId, fps });
        }
      });
    return () => {
      canceled = true;
    };
  }, [sourceAssetId, media, readVideoFrameRate]);
  const fps =
    sourceFps !== null && sourceFps.assetId === sourceAssetId
      ? sourceFps.fps
      : null;

  // Settings, against the contract the catalog serves.
  const stored = readVideoUpscaleData(data);
  const models = catalog.models.filter((row) =>
    UPSCALE_MODELS.includes(row.id)
  );
  const upscale = findUpscaleOperation(models, stored.modelRef);
  const domains = upscale?.operation.settings ?? null;
  const plan = upscale
    ? planUpscaleRender(upscale, stored.settings, source)
    : null;
  const effective = plan?.effective ?? null;
  const ruleError = plan?.issue ?? null;

  // Versions and jobs: the same hooks a Generate video node uses.
  const llmHistory = useLlmHistory({
    canvasId,
    nodeId: id,
    modality: "video",
    notify: config.notify,
    onProjectMedia: (projected) =>
      reactFlow.updateNodeData(id, { media: projected }),
  });
  const mediaBatch = useMediaJobBatch({
    generation: config.generation,
    projectMedia: (media) =>
      flushSync(() => reactFlow.updateNodeData(id, { media })),
    nodeId: id,
    data,
    modality: "video",
    adapter: config.adapter,
    history: llmHistory.history,
    historyHydrated: llmHistory.isHydrated,
    liveModalityMatches: true,
    onMediaCommitted: async (jobId, ref, context, mock) => {
      if (!llmHistory.isHydrated) {
        return { ok: false, error: UPSCALE_MESSAGES.historyNotReady };
      }
      const version = videoVersionOptions(jobId, context, mock, Date.now());
      if (!version.ok) {
        return { ok: false, error: version.error };
      }
      try {
        return await llmHistory.appendMediaVersion(ref, version.options);
      } catch (cause) {
        return {
          ok: false,
          error:
            cause instanceof Error ? cause.message : "History write failed",
        };
      }
    },
    selectBatchWinner: async (batchId) =>
      await llmHistory.selectNewestVersion(batchId),
    notify: config.notify,
  });

  // A number field holding text that is not a number: the card keeps Render
  // off, and the runner refuses a cascade's run too.
  const fieldTextInvalid = React.useRef(false);
  const reportFieldInvalid = React.useCallback((invalid: boolean) => {
    fieldTextInvalid.current = invalid;
  }, []);

  // The runner: a render from the canvas as it is now, never a stale closure.
  const readSourceNow = (): VideoMediaRef | null => {
    const edge = reactFlow
      .getEdges()
      .find(
        (item) => item.target === id && item.targetHandle === config.inHandle
      );
    const node =
      edge === undefined ? undefined : reactFlow.getNode(edge.source);
    if (edge === undefined || node === undefined || !isRecord(node.data)) {
      return null;
    }
    return toVideoRef(
      config.resolveSourcePayload(
        { id: node.id, data: node.data },
        edge.sourceHandle ?? null,
        $flowRuns.get(),
        $flowLlmCompletions.get()
      )
    );
  };
  const handleRun = async (): Promise<NodeRunOutcome> => {
    if (writerStatus !== "owner") {
      return { ok: false, error: READ_ONLY_CANVAS_ERROR };
    }
    if (mediaBatch.hasActiveBatch) {
      return { ok: false, error: VIDEO_BATCH_OPEN_ERROR };
    }
    if (mediaBatch.blocksNewRun) {
      return { ok: false, error: VIDEO_JOB_NEEDS_ATTENTION_ERROR };
    }
    if (!llmHistory.isHydrated || llmHistory.unreadableReason !== null) {
      return { ok: false, error: UPSCALE_MESSAGES.historyNotReady };
    }
    const nodeNow = reactFlow.getNode(id);
    const storedNow = readVideoUpscaleData(
      nodeNow !== undefined && isRecord(nodeNow.data) ? nodeNow.data : {}
    );
    const found = findUpscaleOperation(
      $modelCatalog.get().models,
      storedNow.modelRef
    );
    if (found === null) {
      return { ok: false, error: UPSCALE_MESSAGES.notInCatalog };
    }
    const issue = modelAccessIssue(
      $modelCatalog.get(),
      "video",
      storedNow.modelRef,
      found.operation.operationId
    );
    if (issue) {
      return { ok: false, error: issue };
    }
    const sourceNow = readSourceNow();
    if (sourceNow === null) {
      return { ok: false, error: UPSCALE_MESSAGES.sourceMissing };
    }
    const next = planUpscaleRender(found, storedNow.settings, sourceNow);
    if (next.effective && fieldTextInvalid.current) {
      return { ok: false, error: NOT_A_NUMBER_MESSAGE };
    }
    if (next.issue !== null) {
      return { ok: false, error: next.issue };
    }
    const sent = next.settings;
    const cap = found.operation.constraints.request.maxBytes;
    return await mediaBatch.run({
      version: 2,
      modality: "video",
      input: buildUpscaleSubmit({
        operation: found.operation,
        source: sourceNow,
        settings: sent,
        mock: llmMockEnabled(),
      }),
      maxRequestBytes:
        cap.kind === "known" ? cap.value : MAX_REQUEST_BODY_BYTES,
      runCount: 1,
      gen: {
        modality: "video",
        settings: {},
        operationSettings: sent,
        inputAssetIds: [sourceNow.assetId],
        modelRef: storedNow.modelRef,
        modelName: found.modelName,
        operation: found.operation.operationId,
      },
    });
  };
  // A Render's error stays until a later run, by button or cascade, starts or
  // succeeds, or until a setting changes.
  const [runError, setRunError] = React.useState<string | null>(null);
  const runNode = async (): Promise<NodeRunOutcome> => {
    setRunError(null);
    const outcome = await handleRun();
    if (outcome.ok) {
      setRunError(null);
    }
    return outcome;
  };
  useRegisterNodeRunner(id, runNode);

  const render = () => {
    runNode()
      .then((outcome) => {
        if (
          !outcome.ok &&
          outcome.error !== undefined &&
          outcome.error !== ABORTED_ERROR
        ) {
          setRunError(outcome.error);
        }
      })
      .catch((cause) =>
        setRunError(cause instanceof Error ? cause.message : "Render failed")
      );
  };

  // What the card shows.
  const running = RUNNING_PHASES.includes(mediaBatch.phase);
  const mediaState = getMediaNodeState(mediaBatch.phase, {
    hasOutput: stored.media !== null,
    runnable: wire !== null,
    running,
  });
  usePublishNodeState(id, mediaState.state);

  const selected = llmHistory.selectedVersion;
  const changedSince =
    selected !== null &&
    plan !== null &&
    source !== null &&
    ruleError === null &&
    !upscaleVersionMatches(
      selected.gen,
      plan.settings,
      source.assetId,
      stored.modelRef
    )
      ? selected.number
      : null;
  const unavailable =
    modelAccessIssue(
      catalog,
      "video",
      stored.modelRef,
      upscale?.operation.operationId
    ) ?? (upscale === null ? UPSCALE_MESSAGES.notInCatalog : null);
  const status = upscaleStatus({
    wired: wire !== null,
    hasSource: source !== null,
    sourceIsCollection,
    unavailable,
    ruleError,
    runError: mediaBatch.error ?? runError,
    changedSince,
  });
  const cost =
    plan === null ||
    source === null ||
    (effective === null && ruleError !== null)
      ? null
      : formatUpscaleCost(
          effective === null
            ? estimateGeminiUpscaleCost(source, plan.resolution)
            : estimateUpscaleCost(source.durationMs, effective)
        );
  const largeOutput =
    effective !== null &&
    effective.sizeMode === "resolution" &&
    LARGE_OUTPUT_RESOLUTIONS.includes(effective.targetResolution);
  const isOwner = writerStatus === "owner";
  const canRender =
    isOwner &&
    source !== null &&
    unavailable === null &&
    ruleError === null &&
    !mediaBatch.hasActiveBatch &&
    !mediaBatch.blocksNewRun &&
    llmHistory.isHydrated &&
    llmHistory.unreadableReason === null;

  const changeSettings = (patch: VideoUpscaleSettings, label: string) => {
    setRunError(null);
    history.record(
      label,
      () => {
        const nodeNow = reactFlow.getNode(id);
        const current = readVideoUpscaleData(
          nodeNow !== undefined && isRecord(nodeNow.data) ? nodeNow.data : {}
        ).settings;
        updateData({ settings: mergeUpscaleSettings(current, patch) });
      },
      { scope: fieldScope(id, ["settings"]) }
    );
  };

  const versions = React.useMemo(
    () =>
      (llmHistory.history?.versions ?? []).map((version, index) => ({
        id: version.id,
        displayId: version.number,
        timestamp: new Date(version.finishedAt).toLocaleString(),
        tag: index === 0 ? "Latest" : undefined,
        details: versionDetailsFor(version, UPSCALE_SETTING_NAMES),
      })),
    [llmHistory.history]
  );
  const generationStatus = mediaBatch.generation.statusLabel;
  const footerLeading =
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
        deleteDisabledReason="Stop or dismiss the video jobs first."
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

  const naming = useNodeName(id, VIDEO_UPSCALE_KIND, data).titleProps;

  return (
    <VideoUpscaleCard
      canRender={canRender}
      controlsDisabled={!isOwner || running}
      cost={cost}
      domains={domains}
      effective={effective}
      footerLeading={footerLeading}
      generationStatus={generationStatus}
      headerActions={<NodeCloseButton />}
      headerLabel={mediaState.label}
      inHandle={config.inHandle}
      inputWired={wire !== null}
      largeOutput={largeOutput}
      lifted={dragging}
      modelRef={stored.modelRef}
      models={models}
      modelUnavailable={Boolean(unavailable)}
      nodeState={mediaState.state}
      observers={mediaBatch.observers}
      onAcknowledgeGeneration={mediaBatch.generation.acknowledgeUncertain}
      onInvalidChange={reportFieldInvalid}
      onModelChange={(modelRef) => {
        setRunError(null);
        history.record("Change upscale model", () => updateData({ modelRef }), {
          scope: fieldScope(id, ["modelRef"]),
        });
      }}
      onObserverAction={(jobId, action) => {
        const act =
          action === "retryResult"
            ? mediaBatch.retryResult
            : action === "checkAgain"
              ? mediaBatch.checkAgain
              : mediaBatch.dismiss;
        act(jobId).catch(() => undefined);
      }}
      onRender={render}
      onSettingsChange={changeSettings}
      onStop={
        (isOwner || mediaBatch.generation.mode === "server") &&
        (running || mediaBatch.hasActiveBatch)
          ? () => {
              // Another device's render: a cancel for each of its job ids,
              // and no ledger write (sync spec §10).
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
      resolution={plan?.resolution ?? ""}
      running={running || mediaBatch.hasActiveBatch}
      sourceSize={
        source === null ? null : { width: source.width, height: source.height }
      }
      sourceSummary={
        source === null ? null : describeUpscaleSource(source, fps)
      }
      status={status}
      stopError={mediaBatch.stopError}
      takeOverRunning={mediaBatch.elsewhere?.running === true}
      title={<Node.Title {...naming} />}
    />
  );
}
