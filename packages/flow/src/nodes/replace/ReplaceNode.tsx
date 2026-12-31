import { useStore as useNanoStore } from "@nanostores/react";
import {
  DEFAULT_MODEL_FILTERS,
  DEFAULT_MODEL_SORT,
  type ModelFilterState,
  type ModelSortKey,
} from "@splayflo/models";
import type { InputIntent } from "@splayflo/models/contracts/types";
import {
  ExpandBlock,
  type ImageComparisonSide,
  llmMockEnabled,
  MOTION_PATTERNS,
  ModelPicker,
  Node,
  type NodeRowFaninInput,
  type NodeState,
  Popover,
  PopoverContent,
  PopoverTrigger,
  ReplaceEditor,
  type ReplaceEditorValue,
  useMotionReduced,
  VersionPicker,
} from "@splayflo/uikit";
import { ChevronsUpDown } from "@splayflo/uikit/icons";
import { MAX_REQUEST_BODY_BYTES } from "@splayflo/wire";
import { useQuery } from "@tanstack/react-query";
import {
  useNodeConnections,
  useNodesData,
  useReactFlow,
  useStore,
} from "@xyflow/react";
import { AnimatePresence, motion } from "motion/react";
import * as React from "react";
import { flushSync } from "react-dom";
import { toMediaRef } from "@/assets/toMediaRef";
import { useCanvasHistory } from "@/canvasHistory/CanvasHistoryContext";
import { fieldScope, STRUCTURE_SCOPE } from "@/canvasHistory/scopePresets";
import { NodeCloseButton } from "@/editor/components/NodeCloseButton/NodeCloseButton";
import { CANVAS_UPDATING } from "@/editor/createLeavePreparation";
import { useFlowCanvasId } from "@/editor/FlowCanvasContext";
import {
  useCanvasWriterStatus,
  useFlowLeavePreparation,
} from "@/editor/FlowPersistenceContext";
import { selectedLlmHistoryVersion } from "@/llmHistory/selectedLlmHistoryVersion";
import { useAssetUrl } from "@/nodes/image/useAssetUrl/useAssetUrl";
import { canOfferSamples } from "@/nodes/llm/canOfferSamples";
import {
  MOCK_MODE_CHANGED,
  READ_ONLY_CANVAS_ERROR,
} from "@/nodes/llm/constants";
import { findMuseAction } from "@/nodes/llm/findMuseAction";
import type { GenerationRunOutcome } from "@/nodes/llm/generation/createGenerationController";
import {
  type IssueCopy,
  MediaRunIssueBadge,
} from "@/nodes/llm/generation/MediaRunIssueBadge";
import { useKeyframeThumbs } from "@/nodes/llm/keyframes/useKeyframeThumbs";
import { ModelRefreshAction } from "@/nodes/llm/ModelRefreshAction";
import { modelButtonLabel } from "@/nodes/llm/modelButtonLabel";
import { museActionIssue } from "@/nodes/llm/museActionIssue";
import { operationRunSettings } from "@/nodes/llm/operationRunSettings";
import { TakeOverPanel } from "@/nodes/llm/TakeOverPanel/TakeOverPanel";
import { useLlmHistory } from "@/nodes/llm/useLlmHistory/useLlmHistory";
import { useMediaJobBatch } from "@/nodes/llm/useMediaJobBatch/useMediaJobBatch";
import { versionDetailsFor } from "@/nodes/llm/versionDetailsFor";
import { videoVersionOptions } from "@/nodes/llm/videoVersionOptions";
import { RUNNING_PHASES } from "@/nodes/videoUpscale/constants";
import { DATATYPE_SOCKETS } from "@/registry/datatypeSockets.constants";
import { useFlowStorage } from "@/storage/FlowStorageContext";
import { $flowLlmCompletions } from "@/stores/flowLlmCompletions";
import { flowLlmHistoryFor } from "@/stores/flowLlmHistories";
import { ABORTED_ERROR } from "@/stores/flowNodeRunners";
import { $flowRuns } from "@/stores/flowRuns";
import { $modelCatalog, refreshModelCatalog } from "@/stores/modelCatalog";
import { useNodeName } from "@/utils/useNodeName/useNodeName";
import { usePublishNodeState } from "@/utils/usePublishNodeState/usePublishNodeState";
import { useRegisterNodeRunner } from "@/utils/useRegisterNodeRunner/useRegisterNodeRunner";
import { mergeNodeDataPatch } from "@/utils/useUpdateNodeData/mergeNodeDataPatch";
import { useUpdateNodeData } from "@/utils/useUpdateNodeData/useUpdateNodeData";
import {
  REPLACE_IMAGE_KIND,
  REPLACE_INTENTS,
  REPLACE_KIND,
  REPLACE_KNOWN,
  REPLACE_OWNER,
  REPLACE_ROLE_CHOICES,
  REPLACE_ROLES,
} from "./constants";
import { createReplaceNodeState } from "./createReplaceNodeState";
import { findReplaceOperation } from "./findReplaceOperation";
import { mergeFoundRegions } from "./mergeFoundRegions";
import { planReplacement } from "./planReplacement";
import { prepareReplaceSubmit } from "./prepareReplaceSubmit";
import { ReplaceSettings } from "./ReplaceSettings";
import { readReplaceModelRef } from "./readReplaceModelRef";
import { readReplacementSource } from "./readReplacementSource";
import { readReplaceResolution } from "./readReplaceResolution";
import { readReplaceSetup } from "./readReplaceSetup";
import { replaceInputIssue } from "./replaceInputIssue";
import { replaceVersionComparison } from "./replaceVersionComparison";
import { resolveReplaceInputs } from "./resolveReplaceInputs";
import type { ReplaceNodeConfig, ReplaceSetup } from "./types";
import { useReplaceComparisonAssets } from "./useReplaceComparisonAssets";

export function ReplaceNode({
  id,
  data,
  dragging,
  config,
}: {
  id: string;
  data: Record<string, unknown>;
  dragging: boolean;
  config: ReplaceNodeConfig;
}) {
  const flow = useReactFlow();
  const reduced = useMotionReduced();
  const history = useCanvasHistory();
  const { undoLabel, redoLabel } = useNanoStore(history.$labels);
  const update = useUpdateNodeData(id, mergeNodeDataPatch);
  const owner = useCanvasWriterStatus() === REPLACE_OWNER;
  const preparation = useFlowLeavePreparation();
  const { media } = useFlowStorage();
  const canvasId = useFlowCanvasId();
  const catalog = useNanoStore($modelCatalog);
  const [modelFilters, setModelFilters] = React.useState<ModelFilterState>({
    ...DEFAULT_MODEL_FILTERS,
    recommendedOnly: false,
  });
  const [modelSort, setModelSort] =
    React.useState<ModelSortKey>(DEFAULT_MODEL_SORT);
  const [isModelPickerOpen, setIsModelPickerOpen] = React.useState(false);
  const edges = useStore((store) => store.edges);
  const sourceIds = React.useMemo(
    () =>
      edges
        .filter(
          (edge) => edge.target === id && edge.targetHandle === config.inHandle
        )
        .map((edge) => edge.source),
    [edges, id, config.inHandle]
  );
  const sourceNodes = useNodesData(sourceIds);
  const runs = useNanoStore($flowRuns);
  const completions = useNanoStore($flowLlmCompletions);
  const inputs = React.useMemo(
    () =>
      resolveReplaceInputs({
        nodeId: id,
        inHandle: config.inHandle,
        edges,
        nodes: sourceNodes.map((node) => ({
          ...node,
          position: { x: 0, y: 0 },
        })),
        resolve: (node, handle) =>
          config.resolveSourcePayload(node, handle, runs, completions),
      }),
    [id, config, edges, sourceNodes, runs, completions]
  );
  const setup = readReplaceSetup(data.setup);
  const source =
    inputs.find((input) => input.role === REPLACE_ROLES.source)?.image ?? null;
  const sourceUrl = useAssetUrl(source?.assetId);
  // Saved MIME and size can be stale. Use the same byte inspection as submission.
  const original = useQuery({
    queryKey: ["replace-source", source?.assetId],
    enabled: Boolean(source && sourceUrl.blob),
    queryFn: async () =>
      source && sourceUrl.blob
        ? (await readReplacementSource(source, sourceUrl.blob)).source
        : null,
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  });
  const image =
    source && original.data
      ? { ...source, mime: original.data.mime, size: original.data.size }
      : null;
  const missingSource = source && !sourceUrl.blobPending && !sourceUrl.hasBlob;
  const sourceIssue = missingSource
    ? "The source image could not be loaded."
    : source && !image
      ? (original.error?.message ?? "Checking the source image…")
      : undefined;
  const finder = findMuseAction(catalog.models, "findObjects");
  const findIssue =
    museActionIssue(catalog, "findObjects") ??
    sourceIssue ??
    (finder && image ? replaceInputIssue(finder.operation, image) : undefined);
  const thumbs = useKeyframeThumbs(inputs.map((input) => input.image?.assetId));
  const references = inputs
    .filter((input) => input.role === REPLACE_ROLES.reference)
    .flatMap((input) => {
      const src = input.image ? thumbs.get(input.image.assetId) : undefined;
      return src ? [{ id: input.edgeId, name: input.name, src }] : [];
    });
  // A new card can be created before authenticated discovery settles. Fill
  // only an unchosen model, never a saved selection or an in-flight edit.
  React.useEffect(() => {
    if (!owner || data.modelRef !== "" || data.resolution) {
      return;
    }
    const choice = findMuseAction(catalog.models, "replace");
    if (choice?.available && !museActionIssue(catalog, "replace")) {
      update((node) =>
        node.data.modelRef === "" && !node.data.resolution
          ? { modelRef: choice.operation.modelRef }
          : {}
      );
    }
  }, [catalog, data.modelRef, data.resolution, owner, update]);
  const modelRef = readReplaceModelRef(data.modelRef);
  const candidates = React.useMemo(
    () =>
      catalog.models.filter((model) => findReplaceOperation([model], model.id)),
    [catalog.models]
  );
  const operation = findReplaceOperation(catalog.models, modelRef);
  const editorLabel =
    modelButtonLabel(modelRef, candidates) || "Choose a model";
  const resolution = readReplaceResolution(
    operation?.operation,
    data.resolution
  );
  const reviewAreas = Boolean(
    setup?.source &&
      source &&
      setup.source.width * source.height !== source.width * setup.source.height
  );
  const [editing, setEditing] = React.useState(false);
  const [finding, setFinding] = React.useState(false);
  const [preparing, setPreparing] = React.useState(false);
  const [error, setError] = React.useState<IssueCopy | null>(null);
  const work = React.useRef<AbortController | null>(null);
  React.useEffect(
    () => () => {
      work.current?.abort();
    },
    [source?.assetId]
  );
  const llmHistory = useLlmHistory({
    canvasId,
    nodeId: id,
    modality: "image",
    notify: config.notify,
    onProjectMedia: (ref) => flow.updateNodeData(id, { media: ref }),
  });
  // View state stays outside the source-keyed transient editor reset.
  const [comparing, setComparing] = React.useState(false);
  const [comparisonSide, setComparisonSide] =
    React.useState<ImageComparisonSide>("after");
  const selectedVersion = llmHistory.history
    ? selectedLlmHistoryVersion(llmHistory.history)
    : null;
  const comparison = selectedVersion
    ? replaceVersionComparison(id, selectedVersion)
    : null;
  const comparisonAssets = useReplaceComparisonAssets(
    comparing ? comparison : null
  );
  const shownComparison = comparisonAssets.comparison;
  React.useEffect(() => {
    if (!comparison) {
      setComparing(false);
    }
  }, [comparison?.key]);
  const batch = useMediaJobBatch({
    generation: config.generation,
    nodeId: id,
    data,
    modality: "image",
    adapter: config.adapter,
    history: llmHistory.history,
    historyHydrated: llmHistory.isHydrated,
    liveModalityMatches: true,
    onMediaCommitted: async (jobId, ref, context, mock) => {
      const version = videoVersionOptions(jobId, context, mock, Date.now());
      return version.ok
        ? await llmHistory.appendMediaVersion(ref, version.options)
        : version;
    },
    selectBatchWinner: async (batchId) =>
      await llmHistory.selectNewestVersion(batchId),
    notify: config.notify,
  });
  const running =
    preparing ||
    finding ||
    RUNNING_PHASES.includes(batch.phase) ||
    batch.elsewhere?.running === true;
  const locked = !owner || running;
  const save = (next: ReplaceSetup, label: string, coalesceKey?: string) => {
    if (!owner) {
      return;
    }
    history.record(label, () => update({ setup: next }), {
      scope: fieldScope(id, ["setup"]),
      ...(coalesceKey ? { coalesceKey } : {}),
    });
    setError(null);
  };
  const change = (patch: Partial<ReplaceEditorValue>, discrete = false) => {
    if (!setup || locked) {
      return;
    }
    const regions =
      patch.regions && source
        ? patch.regions.map((region) => ({
            ...region,
            x: region.x / source.width,
            y: region.y / source.height,
            width: region.width / source.width,
            height: region.height / source.height,
          }))
        : setup.regions;
    const pairs = patch.pairs ?? setup.pairs;
    const noteOnly =
      !(discrete || patch.regions) &&
      pairs.length === setup.pairs.length &&
      pairs.some((pair, index) => pair.note !== setup.pairs[index]?.note);
    save(
      { source: source ?? setup.source, regions, pairs },
      "Edit replacement",
      noteOnly
        ? `${id}:replacement-note:${pairs.find((pair, index) => pair.note !== setup.pairs[index]?.note)?.id}`
        : undefined
    );
  };
  const readNow = () => {
    const node = flow.getNode(id);
    const live = readReplaceSetup(node?.data.setup);
    const resolved = resolveReplaceInputs({
      nodeId: id,
      inHandle: config.inHandle,
      edges: flow.getEdges(),
      nodes: flow.getNodes(),
      resolve: (item, handle) =>
        config.resolveSourcePayload(
          item,
          handle,
          $flowRuns.get(),
          $flowLlmCompletions.get()
        ),
    });
    return { node, setup: live, inputs: resolved };
  };
  const find = async () => {
    if (
      !source ||
      locked ||
      !setup ||
      work.current ||
      findIssue ||
      museActionIssue($modelCatalog.get(), "findObjects")
    ) {
      return;
    }
    const controller = new AbortController();
    work.current = controller;
    setFinding(true);
    setError(null);
    try {
      const candidates = await config.findObjects(
        { ...source },
        controller.signal
      );
      if (controller.signal.aborted) {
        return;
      }
      const current = readNow();
      const liveSource = current.inputs.find(
        (input) => input.role === REPLACE_ROLES.source
      )?.image;
      if (!current.setup || liveSource?.assetId !== source.assetId) {
        return;
      }
      save(
        {
          ...current.setup,
          source: { ...source },
          regions: mergeFoundRegions(current.setup.regions, candidates),
        },
        "Find objects"
      );
    } catch (cause) {
      if (!controller.signal.aborted) {
        setError({
          label: "Object search failed",
          detail:
            cause instanceof Error ? cause.message : "Could not find objects.",
        });
      }
    } finally {
      if (work.current === controller) {
        work.current = null;
        setFinding(false);
      }
    }
  };
  const runNode = async (always: boolean): Promise<GenerationRunOutcome> => {
    if (!owner) {
      return { ok: false, error: READ_ONLY_CANVAS_ERROR };
    }
    const current = readNow();
    if (
      !always &&
      toMediaRef(current.node?.data.media)?.kind === REPLACE_IMAGE_KIND
    ) {
      return { ok: true };
    }
    if (!current.setup) {
      return {
        ok: false,
        error: "The replacement setup is unreadable. Reset it before running.",
      };
    }
    if (
      editing ||
      running ||
      work.current ||
      batch.hasActiveBatch ||
      batch.blocksNewRun
    ) {
      return { ok: false, error: "Finish the current selection or job first." };
    }
    if (!llmHistory.isHydrated || llmHistory.unreadableReason) {
      return { ok: false, error: "Image history is not ready." };
    }
    const chosen = findReplaceOperation(
      $modelCatalog.get().models,
      readReplaceModelRef(current.node?.data.modelRef)
    );
    const issue = museActionIssue(
      $modelCatalog.get(),
      "replace",
      readReplaceModelRef(current.node?.data.modelRef) || undefined
    );
    if (issue || !chosen?.available) {
      return {
        ok: false,
        error: issue ?? "Choose a replacement model.",
      };
    }
    const selectedResolution = readReplaceResolution(
      chosen.operation,
      current.node?.data.resolution
    );
    if (selectedResolution.issue) {
      return { ok: false, error: selectedResolution.issue };
    }
    const maxImages = chosen.operation.inputs.references?.maxCount;
    const planned = planReplacement(
      current.setup,
      current.inputs,
      maxImages?.kind === REPLACE_KNOWN ? maxImages.value : undefined
    );
    if (!planned.ok) {
      return planned;
    }
    const finish = preparation?.begin("preparing Replace");
    if (finish === null) {
      return { ok: false, error: CANVAS_UPDATING };
    }
    const ticket = config.generation ? batch.generation.capture() : undefined;
    const controller = new AbortController();
    const mock = llmMockEnabled();
    work.current = controller;
    setPreparing(true);
    setError(null);
    try {
      const prepared = await prepareReplaceSubmit(
        planned.plan,
        media,
        chosen.operation,
        mock,
        current.node?.data.resolution
      );
      if (controller.signal.aborted) {
        return { ok: false, error: ABORTED_ERROR };
      }
      if (mock !== llmMockEnabled()) {
        return { ok: false, error: MOCK_MODE_CHANGED };
      }
      const changed = museActionIssue(
        $modelCatalog.get(),
        "replace",
        chosen.operation.modelRef
      );
      if (changed) {
        return { ok: false, error: changed };
      }
      const { input, plan } = prepared;
      const cap = chosen.operation.constraints.request.maxBytes;
      const outcome = await batch.run(
        {
          version: 2,
          modality: "image",
          input,
          maxRequestBytes:
            cap.kind === REPLACE_KNOWN ? cap.value : MAX_REQUEST_BODY_BYTES,
          runCount: 1,
          gen: {
            ...operationRunSettings("image", input.manifest.settings),
            modelRef: chosen.operation.modelRef,
            modelName: chosen.name,
            operation: chosen.operation.operationId,
            inputAssetIds: [
              plan.source.assetId,
              ...input.assets.map((asset) => asset.ref.assetId),
            ],
            request: input,
            inputMedia: [plan.source, ...plan.references],
          },
        },
        ticket,
        finish
      );
      if (outcome.ok) {
        const record = flowLlmHistoryFor(canvasId, id);
        const projected = record
          ? selectedLlmHistoryVersion(record)?.media
          : undefined;
        if (projected) {
          flushSync(() => flow.updateNodeData(id, { media: projected }));
        }
      }
      if (!outcome.ok && outcome.error && outcome.error !== ABORTED_ERROR) {
        finish?.(new Error(outcome.error));
      }
      return outcome;
    } catch (cause) {
      const error =
        cause instanceof Error ? cause.message : "Replacement failed.";
      if (!controller.signal.aborted) {
        finish?.(new Error(error));
      }
      return {
        ok: false,
        error,
      };
    } finally {
      finish?.();
      if (work.current === controller) {
        work.current = null;
      }
      setPreparing(false);
    }
  };
  useRegisterNodeRunner(id, () => runNode(false));
  const run = () => {
    runNode(true)
      .then((outcome) => {
        if (
          !(outcome.ok || outcome.fromFinalizedBatch) &&
          outcome.error !== ABORTED_ERROR
        ) {
          setError({
            label: "Run failed",
            detail: outcome.error ?? "Replacement failed.",
          });
        }
      })
      .catch((cause: unknown) =>
        setError({
          label: "Run failed",
          detail:
            cause instanceof Error ? cause.message : "Replacement failed.",
        })
      );
  };
  const stop = () => {
    work.current?.abort();
    if (batch.elsewhere?.running) {
      batch.stopElsewhere();
    } else {
      batch.stop();
    }
  };
  const ready = setup ? planReplacement(setup, inputs) : null;
  const editorIssue = (ref: string, saved?: unknown) => {
    const unavailable = museActionIssue(catalog, "replace", ref || undefined);
    if (unavailable) {
      return unavailable;
    }
    const editor = findReplaceOperation(catalog.models, ref);
    if (!editor) {
      return "Choose a replacement model.";
    }
    if (image) {
      return replaceInputIssue(
        editor.operation,
        image,
        ready?.ok ? ready.plan : undefined,
        saved
      );
    }
  };
  const editIssue = editorIssue(modelRef, data.resolution);
  const samplesOnly = canOfferSamples(catalog.access, "image");
  const editAccess = museActionIssue(catalog, "replace", modelRef || undefined);
  const canRun =
    owner &&
    Boolean(ready?.ok && operation?.available && llmHistory.isHydrated) &&
    !resolution.issue &&
    !sourceIssue &&
    !editIssue &&
    !llmHistory.unreadableReason &&
    !running &&
    !editing &&
    !batch.hasActiveBatch &&
    !batch.blocksNewRun;
  const output = toMediaRef(data.media);
  const state: NodeState = running
    ? "running"
    : error || batch.error
      ? "error"
      : output
        ? "complete"
        : canRun
          ? "ready"
          : "idle";
  usePublishNodeState(id, state);
  const setIntent = (edgeId: string, intent: InputIntent) => {
    if (locked) {
      return;
    }
    history.record(
      "Change input role",
      () =>
        flow.setEdges((all) =>
          all.map((edge) =>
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
  };
  const rows: NodeRowFaninInput[] = inputs.map((input) => ({
    edgeId: input.edgeId,
    index: input.index,
    label: input.name,
    datatype: "image",
    resolvedRole:
      input.role === REPLACE_ROLES.source
        ? "Source"
        : input.role === REPLACE_ROLES.exclude
          ? "Exclude"
          : "Reference",
    issue: input.issue,
    roleMenu: REPLACE_ROLE_CHOICES.map((choice) => ({
      label: choice.label,
      selected:
        choice.intent.kind === input.intent.kind &&
        (choice.intent.kind !== REPLACE_INTENTS.explicit ||
          (input.intent.kind === REPLACE_INTENTS.explicit &&
            input.intent.role === choice.intent.role)),
      onSelect: () => setIntent(input.edgeId, choice.intent),
    })),
  }));
  const setupStatus =
    (setup ? null : "The replacement setup is unreadable.") ??
    editIssue ??
    sourceIssue ??
    resolution.issue ??
    inputs.find((input) => input.issue)?.issue;
  const runError =
    error ??
    (batch.error === null
      ? null
      : { label: "Run failed", detail: batch.error });
  const { status, acknowledgeUncertain } = batch.generation;
  const progress =
    status && status.issue === undefined && !status.dismissed
      ? status.label
      : null;
  const naming = useNodeName(id, REPLACE_KIND, data).titleProps;
  const outWired =
    useNodeConnections({ handleType: "source", handleId: config.outHandle })
      .length > 0;
  const versions = (llmHistory.history?.versions ?? []).map((version) => ({
    id: version.id,
    displayId: version.number,
    timestamp: new Date(version.finishedAt).toLocaleString(),
    details: versionDetailsFor(version),
  }));
  return (
    <Node className="w-[624px]" lifted={dragging} state={state}>
      <Node.Header>
        <Node.Status />
        <Node.Title {...naming} />
        <Node.HeaderActions>
          <NodeCloseButton />
        </Node.HeaderActions>
      </Node.Header>
      <Node.Section className="nodrag nopan">
        <Node.Row binding="inline" label="Model" shape="circle" subtype="text">
          <Popover onOpenChange={setIsModelPickerOpen} open={isModelPickerOpen}>
            <PopoverTrigger asChild>
              <button
                aria-description={editIssue}
                aria-label={`Model, ${editorLabel}`}
                className="flex h-(--node-row-line) w-full items-center justify-between gap-2 rounded-field border border-input/80 px-3 font-mono text-sm"
                disabled={locked || !candidates.length}
                title={modelRef || undefined}
                type="button"
              >
                <span className="truncate">{editorLabel}</span>
                <ChevronsUpDown className="size-4 shrink-0 opacity-60" />
              </button>
            </PopoverTrigger>
            <PopoverContent
              align="start"
              className="w-[min(420px,calc(100vw-1rem))] p-0"
              collisionPadding={8}
            >
              <ModelPicker
                allowedModalities={["image"]}
                availableHosts={catalog.hosts}
                filters={modelFilters}
                isLoading={catalog.isLoading}
                isStale={catalog.isStale}
                models={candidates}
                onFiltersChange={setModelFilters}
                onSortChange={setModelSort}
                onValueChange={(value) => {
                  if (
                    locked ||
                    editorIssue(value) ||
                    museActionIssue($modelCatalog.get(), "replace", value) ||
                    !findReplaceOperation($modelCatalog.get().models, value)
                      ?.available
                  ) {
                    return;
                  }
                  history.record(
                    "Change replacement model",
                    () => update({ modelRef: value, resolution: null }),
                    { scope: fieldScope(id, ["modelRef", "resolution"]) }
                  );
                  setIsModelPickerOpen(false);
                }}
                rowState={(candidate) => {
                  const reason = editorIssue(candidate.id);
                  return reason
                    ? { disabled: true, reason }
                    : { disabled: false };
                }}
                sort={modelSort}
                value={modelRef}
              />
            </PopoverContent>
          </Popover>
        </Node.Row>
      </Node.Section>
      <Node.Section>
        <Node.Row
          {...DATATYPE_SOCKETS.image}
          binding="fanin"
          faninInputs={rows}
          faninLocked={locked}
          handleId={config.inHandle}
          label="Inputs"
          wiredCount={inputs.length}
        />
      </Node.Section>
      <AnimatePresence initial={false}>
        {source && !comparing ? (
          <ExpandBlock key="live-source">
            <Node.Section className="pt-0">
              <Node.Help className="truncate" title={source.name}>
                {source.name}
              </Node.Help>
              <AnimatePresence initial={false}>
                {reviewAreas ? (
                  <ExpandBlock className="pt-2" key="review-areas">
                    <Node.Help>Review areas</Node.Help>
                  </ExpandBlock>
                ) : null}
              </AnimatePresence>
            </Node.Section>
          </ExpandBlock>
        ) : null}
      </AnimatePresence>
      <AnimatePresence initial={false}>
        {setup ? (
          <ExpandBlock key="editor">
            <ReplaceEditor
              comparison={
                comparison
                  ? {
                      active: comparing,
                      onActiveChange: (active) => {
                        setComparing(active);
                        setComparisonSide("after");
                        setEditing(false);
                      },
                      after: shownComparison?.after ?? comparison.after,
                      image: shownComparison
                        ? {
                            pairKey: shownComparison.key,
                            before: shownComparison.before
                              ? {
                                  ...shownComparison.before,
                                  ...comparisonAssets.before,
                                }
                              : null,
                            after: {
                              ...shownComparison.after,
                              ...comparisonAssets.after,
                            },
                            afterLabel: `After · v${shownComparison.versionNumber}`,
                            selectedSide: comparisonSide,
                            onSideChange: setComparisonSide,
                            pending: comparisonAssets.pending,
                            onPairReady: comparisonAssets.onPairReady,
                          }
                        : null,
                    }
                  : undefined
              }
              findDisabledReason={
                findIssue
                  ? `${findIssue} Use Draw area to select regions manually.`
                  : undefined
              }
              finding={finding}
              history={{
                undo: history.undo,
                redo: history.redo,
                canUndo: Boolean(undoLabel),
                canRedo: Boolean(redoLabel),
              }}
              onChange={change}
              onEditingChange={setEditing}
              onFindObjects={() => {
                find();
              }}
              onRefreshModels={
                findIssue && !catalog.isLoading && !editAccess && !sourceIssue
                  ? refreshModelCatalog
                  : undefined
              }
              pairs={setup.pairs}
              readOnly={locked}
              references={references}
              regions={
                source
                  ? setup.regions.map((region) => ({
                      ...region,
                      x: region.x * source.width,
                      y: region.y * source.height,
                      width: region.width * source.width,
                      height: region.height * source.height,
                    }))
                  : []
              }
              source={
                source && sourceUrl.src
                  ? {
                      src: sourceUrl.src,
                      width: source.width,
                      height: source.height,
                    }
                  : null
              }
              sourceIdentity={source?.assetId}
            />
          </ExpandBlock>
        ) : null}
      </AnimatePresence>
      <Node.Section>
        <Node.OutputRow
          {...DATATYPE_SOCKETS.image}
          handleId={config.outHandle}
          label="Image"
          leading={
            <MediaRunIssueBadge
              actionError={batch.stopError}
              generationIssue={status?.issue}
              nodeLabel="Replace"
              observers={batch.observers}
              onAcknowledgeGeneration={acknowledgeUncertain}
              onObserverAction={(id, action) => {
                batch[action](id).catch(() => undefined);
              }}
              output="image"
              runError={runError}
            />
          }
          socketState={outWired ? "wired" : "idle"}
        />
      </Node.Section>
      <AnimatePresence initial={false}>
        {setupStatus ? (
          <ExpandBlock key={setupStatus}>
            <Node.Section className="pt-0">
              <Node.StatusPanel
                tone={
                  samplesOnly && setupStatus === editAccess
                    ? "warning"
                    : "danger"
                }
              >
                {setupStatus}
                <ModelRefreshAction
                  output="image"
                  show={
                    Boolean(editAccess) &&
                    (!samplesOnly ||
                      catalog.access?.status.replace === "configured")
                  }
                />
                <AnimatePresence initial={false}>
                  {missingSource || original.error ? (
                    <ExpandBlock className="pt-3" key="refresh-source">
                      <Node.Action
                        onClick={() => {
                          if (missingSource) {
                            sourceUrl.retry();
                          } else {
                            original.refetch().catch(() => undefined);
                          }
                        }}
                        shape="text"
                        tone="inherit"
                      >
                        Check source again
                      </Node.Action>
                    </ExpandBlock>
                  ) : null}
                  {setup ? null : (
                    <ExpandBlock className="pt-3" key="reset">
                      <Node.Action
                        onClick={() =>
                          save(
                            createReplaceNodeState().setup,
                            "Reset replacement setup"
                          )
                        }
                        shape="text"
                      >
                        Reset setup
                      </Node.Action>
                    </ExpandBlock>
                  )}
                </AnimatePresence>
              </Node.StatusPanel>
            </Node.Section>
          </ExpandBlock>
        ) : null}
        {batch.elsewhere?.canTakeOver ? (
          <ExpandBlock key="takeover">
            <Node.Section className="pt-0">
              <TakeOverPanel
                onTakeOver={batch.takeOver}
                running={batch.elsewhere.running}
              />
            </Node.Section>
          </ExpandBlock>
        ) : null}
      </AnimatePresence>
      <ReplaceSettings
        disabled={locked || !operation}
        onChange={(value, imageResolution) => {
          if (locked || (value !== undefined && !operation)) {
            return;
          }
          history.record(
            "Change replacement resolution",
            () =>
              update({
                resolution:
                  value === undefined || !operation
                    ? null
                    : {
                        modelRef,
                        operationId: operation.operation.operationId,
                        value,
                        ...(imageResolution === undefined
                          ? {}
                          : { imageResolution }),
                      },
              }),
            { scope: fieldScope(id, ["resolution"]) }
          );
          setError(null);
        }}
        operation={operation?.operation}
        resolution={resolution}
      />
      <Node.RunFooter
        canRun={canRun}
        isRunning={running}
        leading={
          <div className="flex min-w-0 items-center gap-2">
            <AnimatePresence initial={false}>
              {llmHistory.selectedVersion ? (
                <motion.div
                  className="shrink-0"
                  key="versions"
                  {...MOTION_PATTERNS.popover}
                  initial={reduced ? false : MOTION_PATTERNS.popover.initial}
                >
                  <VersionPicker
                    deleteDisabled={batch.blocksDeletion}
                    disabled={running}
                    onChange={(value) => {
                      if (typeof value === "string") {
                        llmHistory
                          .selectVersion(value)
                          .catch((cause: unknown) =>
                            config.notify(
                              cause instanceof Error
                                ? cause.message
                                : "History update failed."
                            )
                          );
                      }
                    }}
                    onDelete={(value) => {
                      if (typeof value === "string") {
                        llmHistory
                          .deleteVersion(value)
                          .catch((cause: unknown) =>
                            config.notify(
                              cause instanceof Error
                                ? cause.message
                                : "History update failed."
                            )
                          );
                      }
                    }}
                    value={llmHistory.selectedVersion.id}
                    versions={versions}
                  />
                </motion.div>
              ) : null}
              {progress === null ? null : (
                <motion.output
                  className="min-w-0 text-muted-foreground text-xs/3"
                  key="progress"
                  {...MOTION_PATTERNS.popover}
                  initial={reduced ? false : MOTION_PATTERNS.popover.initial}
                >
                  {progress}
                </motion.output>
              )}
            </AnimatePresence>
          </div>
        }
        onRun={run}
        onStop={stop}
      />
    </Node>
  );
}
