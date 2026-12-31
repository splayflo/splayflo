import { useStore as useNanoStore } from "@nanostores/react";
import { contractNodeKind } from "@splayflo/models";
import {
  ExpandBlock,
  llmMockEnabled,
  Node,
  VersionPicker,
} from "@splayflo/uikit";
import { MAX_REQUEST_BODY_BYTES } from "@splayflo/wire";
import {
  useNodeConnections,
  useNodesData,
  useReactFlow,
  useStore,
} from "@xyflow/react";
import { AnimatePresence, useIsPresent } from "motion/react";
import * as React from "react";
import { toMediaRef } from "@/assets/toMediaRef";
import { useCanvasHistory } from "@/canvasHistory/CanvasHistoryContext";
import { fieldScope, STRUCTURE_SCOPE } from "@/canvasHistory/scopePresets";
import { NodeCloseButton } from "@/editor/components/NodeCloseButton/NodeCloseButton";
import {
  CANVAS_UPDATING,
  type FinishCanvasActivity,
} from "@/editor/createLeavePreparation";
import { useFlowCanvasId } from "@/editor/FlowCanvasContext";
import {
  useCanvasWriterStatus,
  useFlowLeavePreparation,
} from "@/editor/FlowPersistenceContext";
import {
  IMAGE_BATCH_OPEN_ERROR,
  MOCK_MODE_CHANGED,
  READ_ONLY_CANVAS_ERROR,
  RUNNING_ELSEWHERE_LABEL,
} from "@/nodes/llm/constants";
import { getMediaNodeState } from "@/nodes/llm/getMediaNodeState";
import { modelAccessIssue } from "@/nodes/llm/modelAccessIssue";
import { readRunCount } from "@/nodes/llm/readRunCount";
import { useLlmHistory } from "@/nodes/llm/useLlmHistory/useLlmHistory";
import { useMediaJobBatch } from "@/nodes/llm/useMediaJobBatch/useMediaJobBatch";
import { versionDetailsFor } from "@/nodes/llm/versionDetailsFor";
import { videoVersionOptions } from "@/nodes/llm/videoVersionOptions";
import { RUNNING_PHASES } from "@/nodes/videoUpscale/constants";
import { upscaleVersionMatches } from "@/nodes/videoUpscale/upscaleVersionMatches";
import { useOptionalCanvasLease } from "@/storage/CanvasLeaseContext";
import { useFlowStorage } from "@/storage/FlowStorageContext";
import { $flowLlmCompletions } from "@/stores/flowLlmCompletions";
import { ABORTED_ERROR, type NodeRunOutcome } from "@/stores/flowNodeRunners";
import { $flowRuns } from "@/stores/flowRuns";
import { $modelCatalog } from "@/stores/modelCatalog";
import { isRecord } from "@/utils/isRecord";
import { pickRecordKeys } from "@/utils/pickRecordKeys";
import { shallowEqualRecords } from "@/utils/shallowEqualRecords";
import { useCascadeRun } from "@/utils/useCascadeRun/useCascadeRun";
import { useNodeName } from "@/utils/useNodeName/useNodeName";
import { usePublishNodeState } from "@/utils/usePublishNodeState/usePublishNodeState";
import { useRegisterNodeRunner } from "@/utils/useRegisterNodeRunner/useRegisterNodeRunner";
import { useStoreSlice } from "@/utils/useStoreSlice/useStoreSlice";
import { mergeNodeDataPatch } from "@/utils/useUpdateNodeData/mergeNodeDataPatch";
import { useUpdateNodeData } from "@/utils/useUpdateNodeData/useUpdateNodeData";
import {
  DEFAULT_IMAGE_UPSCALE_MODEL,
  IMAGE_UPSCALE_IN,
  IMAGE_UPSCALE_KIND,
  IMAGE_UPSCALE_OUT,
} from "./constants";
import { ImageUpscaleCard } from "./ImageUpscaleCard";
import { imageUpscaleSource, planImageUpscale } from "./planImageUpscale";
import type { ImageUpscaleNodeConfig, ImageUpscaleSettings } from "./types";
import { validateImageUpscaleConnections } from "./validateImageUpscaleConnections";

const NAMES = {
  upscaleFactor: "Scale",
  noiseScale: "Noise scale",
  outputFormat: "Format",
  resolution: "Resolution",
  seed: "Seed",
};
type Wire = { source: string; sourceHandle: string | null };
const sameWire = (a: Wire | null, b: Wire | null) =>
  a === b ||
  (a !== null &&
    b !== null &&
    a.source === b.source &&
    a.sourceHandle === b.sourceHandle);

function FooterSurface({ children }: { children: React.ReactNode }) {
  const present = useIsPresent();
  return (
    <ExpandBlock containerClassName="col-start-1 row-start-1">
      <div aria-hidden={!present} inert={!present}>
        {children}
      </div>
    </ExpandBlock>
  );
}

export function ImageUpscaleNode({
  id,
  data,
  dragging,
  config,
}: {
  id: string;
  data: Record<string, unknown>;
  dragging: boolean;
  config: ImageUpscaleNodeConfig;
}) {
  const flow = useReactFlow();
  const update = useUpdateNodeData(id, mergeNodeDataPatch);
  const history = useCanvasHistory();
  const owner = useCanvasWriterStatus() === "owner";
  const preparation = useFlowLeavePreparation();
  const lease = useOptionalCanvasLease();
  const { media } = useFlowStorage();
  const canvasId = useFlowCanvasId();
  const catalog = useNanoStore($modelCatalog);
  const wire = useStore((store) => {
    const edge = store.edges.find(
      (item) => item.target === id && item.targetHandle === IMAGE_UPSCALE_IN
    );
    return edge
      ? { source: edge.source, sourceHandle: edge.sourceHandle ?? null }
      : null;
  }, sameWire);
  const edgeProblem = useStore((store) =>
    validateImageUpscaleConnections(
      store.edges.filter((edge) => edge.target === id)
    )
  );
  const invalidEdges = useStore(
    (store) =>
      store.edges.filter(
        (edge) => edge.target === id && edge.targetHandle !== IMAGE_UPSCALE_IN
      ),
    (a, b) =>
      a.length === b.length && a.every((edge, index) => edge === b[index])
  );
  const invalidSourceIds = React.useMemo(
    () => [...new Set(invalidEdges.map((edge) => edge.source))],
    [invalidEdges]
  );
  const invalidSources = useNodesData(invalidSourceIds);
  const ids = React.useMemo(() => (wire ? [wire.source] : []), [wire]);
  const nodes = useNodesData(ids);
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
  const node = nodes[0];
  const payload =
    wire && node && isRecord(node.data)
      ? config.resolveSourcePayload(
          { id: node.id, data: node.data },
          wire.sourceHandle,
          runs,
          completions
        )
      : undefined;
  const source = imageUpscaleSource(payload);
  const outputWired =
    useNodeConnections({ handleType: "source", handleId: IMAGE_UPSCALE_OUT })
      .length > 0;
  const modelRef =
    typeof data.modelRef === "string" && data.modelRef
      ? data.modelRef
      : DEFAULT_IMAGE_UPSCALE_MODEL;
  const raw = isRecord(data.settings) ? data.settings : {};
  const settings: ImageUpscaleSettings = {
    ...(typeof raw.upscaleFactor === "number"
      ? { upscaleFactor: raw.upscaleFactor }
      : {}),
    ...(typeof raw.noiseScale === "number"
      ? { noiseScale: raw.noiseScale }
      : {}),
    ...(raw.outputFormat === "webp" ||
    raw.outputFormat === "png" ||
    raw.outputFormat === "jpg" ||
    raw.outputFormat === "jpeg"
      ? { outputFormat: raw.outputFormat }
      : {}),
    ...(raw.resolution === "2K" || raw.resolution === "4K"
      ? { resolution: raw.resolution }
      : {}),
    ...(typeof raw.seed === "number" ? { seed: raw.seed } : {}),
  };
  const models = catalog.models.filter(
    (row) =>
      contractNodeKind(row.id) === IMAGE_UPSCALE_KIND &&
      row.operationProjection !== undefined
  );
  const model = models.find((row) => row.id === modelRef);
  const modelError = model
    ? modelAccessIssue(
        catalog,
        "image",
        model.id,
        model.operationProjection?.selectionPolicy.outputs.find(
          (row) => row.modality === "image"
        )?.defaultOperationId
      )
    : (modelAccessIssue(catalog, "image", modelRef) ??
      "The saved image upscaler is unavailable. Choose a compatible model or refresh the model list.");
  const planned = source
    ? planImageUpscale(catalog.models, data, source, llmMockEnabled())
    : null;
  const llmHistory = useLlmHistory({
    canvasId,
    nodeId: id,
    modality: "image",
    notify: config.notify,
    onProjectMedia: (projected) =>
      flow.updateNodeData(id, { media: projected }),
  });
  const batch = useMediaJobBatch({
    nodeId: id,
    data,
    modality: "image",
    adapter: config.adapter,
    history: llmHistory.history,
    historyHydrated: llmHistory.isHydrated,
    liveModalityMatches: true,
    onMediaCommitted: async (jobId, ref, context, mock) => {
      if (!llmHistory.isHydrated) {
        return { ok: false, error: "History is not ready." };
      }
      const version = videoVersionOptions(
        jobId,
        context,
        mock,
        Date.now(),
        "image"
      );
      if (!version.ok) {
        return version;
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
  const invalid = React.useRef(false);
  const [runError, setRunError] = React.useState<string | null>(null);
  const handleRun = async (
    admitted?: FinishCanvasActivity
  ): Promise<NodeRunOutcome> => {
    if (!owner) {
      return { ok: false, error: READ_ONLY_CANVAS_ERROR };
    }
    if (batch.hasActiveBatch) {
      return { ok: false, error: IMAGE_BATCH_OPEN_ERROR };
    }
    if (batch.blocksNewRun) {
      return {
        ok: false,
        error: "Resolve the image job before running again.",
      };
    }
    if (
      !llmHistory.isHydrated ||
      llmHistory.unreadableReason !== null ||
      llmHistory.isSelecting
    ) {
      return { ok: false, error: "History is not ready." };
    }
    const edges = flow.getEdges().filter((edge) => edge.target === id);
    const issue = validateImageUpscaleConnections(edges);
    if (issue) {
      return {
        ok: false,
        error:
          issue === "invalid-connection"
            ? "Invalid connection: remove the wire from the undeclared input."
            : "Connect exactly one image.",
      };
    }
    const edge = edges[0];
    const upstream = edge ? flow.getNode(edge.source) : undefined;
    const current =
      edge && upstream && isRecord(upstream.data)
        ? imageUpscaleSource(
            config.resolveSourcePayload(
              { id: upstream.id, data: upstream.data },
              edge.sourceHandle,
              $flowRuns.get(),
              $flowLlmCompletions.get()
            )
          )
        : null;
    if (!current) {
      return {
        ok: false,
        error: "One image is required; select a single image.",
      };
    }
    if (invalid.current) {
      return { ok: false, error: "Finish or correct the numeric settings." };
    }
    const frozenSource = { ...current };
    const liveNode = flow.getNode(id);
    const liveData = liveNode && isRecord(liveNode.data) ? liveNode.data : {};
    const runCount = readRunCount(liveData.runCount);
    const plan = planImageUpscale(
      $modelCatalog.get().models,
      liveData,
      frozenSource,
      llmMockEnabled()
    );
    if (!plan.ok) {
      return plan;
    }
    const issueNow = modelAccessIssue(
      $modelCatalog.get(),
      "image",
      plan.input.manifest.modelRef,
      plan.input.manifest.operationId
    );
    if (issueNow) {
      return { ok: false, error: issueNow };
    }
    let blob: Blob | undefined;
    try {
      blob = await media.get(frozenSource.assetId);
    } catch {
      return { ok: false, error: "The source image cannot be read." };
    }
    if (!blob) {
      return { ok: false, error: "The source image cannot be read." };
    }
    if (plan.input.manifest.mock !== llmMockEnabled()) {
      return { ok: false, error: MOCK_MODE_CHANGED };
    }
    const cap = plan.operation.constraints.request.maxBytes;
    return await batch.run(
      {
        version: 2,
        modality: "image",
        input: plan.input,
        generateSeed:
          plan.operation.settings.seed !== undefined &&
          !plan.input.manifest.settings.some(
            (setting) => setting.key === "seed"
          ),
        retainFinalSubmission: true,
        maxRequestBytes:
          cap.kind === "known" ? cap.value : MAX_REQUEST_BODY_BYTES,
        runCount,
        gen: {
          modality: "image",
          settings: {},
          modelRef: plan.modelRef,
          modelName: plan.modelName,
          operation: plan.operation.operationId,
          inputMedia: [frozenSource],
          inputAssetIds: [frozenSource.assetId],
        },
      },
      undefined,
      admitted
    );
  };
  const runNode = async (): Promise<NodeRunOutcome> => {
    const finish = preparation?.begin("preparing Image Upscale");
    if (finish === null) {
      return { ok: false, error: CANVAS_UPDATING };
    }
    setRunError(null);
    try {
      const outcome = await handleRun(finish);
      if (!outcome.ok && outcome.error && outcome.error !== ABORTED_ERROR) {
        setRunError(outcome.error);
        finish?.(new Error(outcome.error));
      }
      return outcome;
    } finally {
      finish?.();
    }
  };
  useRegisterNodeRunner(id, runNode);
  const runCascade = useCascadeRun(id, config.notify);
  const running = RUNNING_PHASES.includes(batch.phase);
  const projected = toMediaRef(data.media);
  const result = projected?.kind === "image" ? projected : null;
  const state = getMediaNodeState(batch.phase, {
    hasOutput: result !== null,
    runnable: wire !== null,
    running,
  });
  usePublishNodeState(id, state.state);
  const selected = llmHistory.selectedVersion;
  const versions = (llmHistory.history?.versions ?? []).map(
    (version, index) => ({
      id: version.id,
      displayId: version.number,
      timestamp: new Date(version.finishedAt).toLocaleString(),
      tag: index === 0 ? "Latest" : undefined,
      details: versionDetailsFor(version, NAMES),
    })
  );
  const canSelectResult = owner && !selected && versions.length > 0;
  const footer = batch.elsewhere?.running ? (
    <span className="text-muted-foreground text-xs">
      {RUNNING_ELSEWHERE_LABEL}
    </span>
  ) : batch.connection !== "ok" ? (
    <span className="text-muted-foreground text-xs">
      {batch.connection === "waiting_for_slot"
        ? "Waiting for a free slot"
        : "Reconnecting…"}
    </span>
  ) : selected && versions.length ? (
    <VersionPicker
      deleteDisabled={batch.blocksDeletion}
      deleteDisabledReason="Stop or dismiss the image jobs first."
      disabled={running}
      onChange={(value) => {
        if (typeof value === "string") {
          llmHistory.selectVersion(value).catch(() => undefined);
        }
      }}
      onDelete={(value) => {
        if (typeof value === "string") {
          llmHistory.deleteVersion(value).catch(() => undefined);
        }
      }}
      value={selected.id}
      versions={versions}
    />
  ) : canSelectResult ? (
    <Node.Action
      disabled={running || batch.hasActiveBatch}
      onClick={() => {
        llmHistory.selectNewestVersion().catch(() => undefined);
      }}
      shape="text"
    >
      Select latest result
    </Node.Action>
  ) : null;
  const footerKey = batch.elsewhere?.running
    ? "elsewhere"
    : batch.connection !== "ok"
      ? "connection"
      : canSelectResult
        ? "recover"
        : selected && versions.length
          ? "version"
          : null;
  const changed =
    selected &&
    source &&
    planned?.ok &&
    !upscaleVersionMatches(
      {
        ...selected.gen,
        operationSettings: selected.gen.operationSettings?.filter(
          (setting) => setting.origin !== "generated"
        ),
      },
      planned.input.manifest.settings,
      source.assetId,
      modelRef
    );
  const status =
    batch.error ??
    runError ??
    (edgeProblem === "invalid-connection"
      ? "Invalid connection: remove the wire from the undeclared input."
      : modelError
        ? modelError
        : edgeProblem
          ? "Connect exactly one image."
          : source
            ? planned && !planned.ok
              ? planned.error
              : null
            : "One image is required; select a single image.");
  const naming = useNodeName(
    id,
    IMAGE_UPSCALE_KIND,
    data,
    () => owner
  ).titleProps;
  const sourceName = source?.name.replace(/\.[^.]+$/, "").trim();
  return (
    <ImageUpscaleCard
      canRun={
        owner &&
        !edgeProblem &&
        !modelError &&
        (source !== null || payload === undefined || payload === null) &&
        (planned === null || planned.ok) &&
        !batch.hasActiveBatch &&
        !batch.blocksNewRun &&
        llmHistory.isHydrated &&
        llmHistory.unreadableReason === null
      }
      catalog={catalog}
      changedVersion={selected && changed ? selected.number : null}
      disabled={!owner || running || batch.hasActiveBatch}
      footerLeading={
        <div className="grid">
          <AnimatePresence initial={false}>
            {footerKey ? (
              <FooterSurface key={footerKey}>{footer}</FooterSurface>
            ) : null}
          </AnimatePresence>
        </div>
      }
      headerActions={<NodeCloseButton />}
      headerLabel={state.label}
      inputWired={wire !== null}
      invalidConnections={invalidEdges.map((edge) => {
        const sourceNode = invalidSources.find(
          (item) => item.id === edge.source
        );
        const name =
          sourceNode && typeof sourceNode.data.name === "string"
            ? sourceNode.data.name.trim()
            : "";
        return {
          id: edge.id,
          source: name ? `${name} (${edge.source})` : edge.source,
          targetHandle: edge.targetHandle ?? "(none)",
        };
      })}
      lifted={dragging}
      modelRef={modelRef}
      models={models}
      modelUnavailable={Boolean(modelError)}
      nodeState={state.state}
      observers={batch.observers}
      onInvalidChange={(value) => {
        invalid.current = value;
      }}
      onModelChange={(value) => {
        setRunError(null);
        history.record(
          "Change upscale model",
          () =>
            update({
              modelRef: value,
              ...(value === modelRef ? {} : { settings: {} }),
            }),
          { scope: fieldScope(id, ["modelRef", "settings"]) }
        );
      }}
      onObserverAction={(jobId, action) => {
        const act =
          action === "retryResult"
            ? batch.retryResult
            : action === "checkAgain"
              ? batch.checkAgain
              : batch.dismiss;
        act(jobId).catch(() => undefined);
      }}
      onRemoveInvalidConnection={(edgeId) => {
        if (!owner || (lease !== null && lease.status.get() !== "owner")) {
          return;
        }
        const edge = flow.getEdges().find((item) => item.id === edgeId);
        if (
          !edge ||
          edge.target !== id ||
          edge.targetHandle === IMAGE_UPSCALE_IN
        ) {
          return;
        }
        setRunError(null);
        history.record(
          "Detach invalid input",
          () => flow.deleteElements({ edges: [{ id: edgeId }] }),
          { scope: STRUCTURE_SCOPE }
        );
      }}
      onReset={() =>
        history.record(
          "Reset upscale settings",
          () => update({ settings: {} }),
          { scope: fieldScope(id, ["settings"]) }
        )
      }
      onRun={() => {
        runCascade().catch((cause) =>
          setRunError(cause instanceof Error ? cause.message : "Run failed")
        );
      }}
      onRunCountChange={(value) =>
        history.record("Change run count", () => update({ runCount: value }), {
          scope: fieldScope(id, ["runCount"]),
        })
      }
      onSettingsChange={(patch, gesture) => {
        setRunError(null);
        history.record(
          "Change upscale settings",
          () => {
            const current = flow.getNode(id);
            const existing =
              current && isRecord(current.data.settings)
                ? current.data.settings
                : {};
            const next = { ...existing, ...patch };
            if (patch.seed === undefined && "seed" in patch) {
              Reflect.deleteProperty(next, "seed");
            }
            update({ settings: next });
          },
          {
            scope: fieldScope(id, ["settings"]),
            ...(gesture
              ? { coalesceKey: `${id}:upscale:${Object.keys(patch).join(",")}` }
              : {}),
          }
        );
      }}
      onSettingsCommit={() => history.breakCoalescing()}
      onStartNewHistory={llmHistory.startNewHistory}
      onStop={
        owner && (running || batch.hasActiveBatch)
          ? () => {
              (batch.elsewhere ? batch.stopElsewhere() : batch.stop()).catch(
                () => undefined
              );
            }
          : undefined
      }
      onTakeOver={batch.elsewhere?.canTakeOver ? batch.takeOver : undefined}
      outputWired={outputWired}
      resultSize={result}
      runCount={readRunCount(data.runCount)}
      running={running || batch.hasActiveBatch}
      runProgress={batch.progress ?? undefined}
      settings={settings}
      sourceSize={source}
      status={status}
      stopError={batch.stopError}
      takeOverRunning={batch.elsewhere?.running === true}
      title={
        <Node.Title
          {...naming}
          name={
            naming.name ||
            (data.nameCleared !== true && sourceName
              ? `Upscale ${sourceName}`
              : "")
          }
        />
      }
      unreadableReason={llmHistory.unreadableReason}
    />
  );
}
