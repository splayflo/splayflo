import { useStore as useNanoStore } from "@nanostores/react";
import {
  SEGMENT_IMAGE_MODEL,
  SEGMENT_IMAGE_OPERATION,
} from "@splayflo/models/contracts/models/fal/sam3Image";
import { llmMockEnabled, Node, VersionPicker } from "@splayflo/uikit";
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
import { useSandboxMode } from "@/editor/FlowInteractionContext";
import { useCanvasWriterStatus } from "@/editor/FlowPersistenceContext";
import { imageUpscaleSource } from "@/nodes/imageUpscale/planImageUpscale";
import {
  MOCK_MODE_CHANGED,
  READ_ONLY_CANVAS_ERROR,
} from "@/nodes/llm/constants";
import type { GenerationRunOutcome } from "@/nodes/llm/generation/createGenerationController";
import { useServerGeneration } from "@/nodes/llm/generation/useServerGeneration";
import { getMediaNodeState } from "@/nodes/llm/getMediaNodeState";
import { modelAccessIssue } from "@/nodes/llm/modelAccessIssue";
import { useLlmHistory } from "@/nodes/llm/useLlmHistory/useLlmHistory";
import { versionDetailsFor } from "@/nodes/llm/versionDetailsFor";
import { useFlowStorage } from "@/storage/FlowStorageContext";
import { $flowLlmCompletions } from "@/stores/flowLlmCompletions";
import { ABORTED_ERROR } from "@/stores/flowNodeRunners";
import { $flowRuns } from "@/stores/flowRuns";
import { $modelCatalog } from "@/stores/modelCatalog";
import { isRecord } from "@/utils/isRecord";
import { useNodeName } from "@/utils/useNodeName/useNodeName";
import { usePublishNodeState } from "@/utils/usePublishNodeState/usePublishNodeState";
import { useRegisterNodeRunner } from "@/utils/useRegisterNodeRunner/useRegisterNodeRunner";
import { mergeNodeDataPatch } from "@/utils/useUpdateNodeData/mergeNodeDataPatch";
import { useUpdateNodeData } from "@/utils/useUpdateNodeData/useUpdateNodeData";
import {
  SEGMENT_IMAGE_CUTOUT,
  SEGMENT_IMAGE_IN,
  SEGMENT_IMAGE_KIND,
  SEGMENT_IMAGE_MASK,
} from "./constants";
import type { SegmentImageNodeConfig } from "./createSegmentImageNodeDefinition";
import { planSegmentImage } from "./planSegmentImage";
import { SegmentImageCard } from "./SegmentImageCard";
import { segmentVersionOutputs } from "./segmentVersionOutputs";

type Wire = {
  source: string;
  sourceHandle?: string | null;
  targetHandle?: string | null;
};
const NO_SOURCE = "Connect exactly one readable image.";
const INVALID_WIRE = "Remove the wire from the undeclared input.";
const UNREADABLE_SOURCE = "The source image could not be read.";
const UPDATING_HISTORY = "History is not ready.";

function checkWire(wires: readonly Wire[]) {
  if (wires.some(({ targetHandle }) => targetHandle !== SEGMENT_IMAGE_IN)) {
    return INVALID_WIRE;
  }
  return wires.length === 1 ? null : NO_SOURCE;
}

function sourceFor(
  config: SegmentImageNodeConfig,
  wire: Wire | undefined,
  upstream: { id: string; data: unknown } | undefined
) {
  return wire && upstream && isRecord(upstream.data)
    ? imageUpscaleSource(
        config.resolveSourcePayload(
          { id: upstream.id, data: upstream.data },
          wire.sourceHandle,
          $flowRuns.get(),
          $flowLlmCompletions.get()
        )
      )
    : null;
}

function objectFrom(data: Record<string, unknown>) {
  return typeof data.object === "string" ? data.object : "";
}

export function SegmentImageNode({
  id,
  data,
  dragging,
  config,
}: {
  id: string;
  data: Record<string, unknown>;
  dragging: boolean;
  config: SegmentImageNodeConfig;
}) {
  const flow = useReactFlow();
  const canvasId = useFlowCanvasId();
  const owner = useCanvasWriterStatus() === "owner";
  const sandbox = useSandboxMode();
  const { media } = useFlowStorage();
  const undo = useCanvasHistory();
  const update = useUpdateNodeData(id, mergeNodeDataPatch);
  const catalog = useNanoStore($modelCatalog);
  const wires = useStore(
    ({ edges }) => edges.filter((edge) => edge.target === id),
    (a, b) =>
      a.length === b.length && a.every((edge, index) => edge === b[index])
  );
  const wire = wires[0];
  const upstream = useNodesData(wire?.source ?? "");
  const source = sourceFor(config, wire, upstream ?? undefined);
  const maskWired =
    useNodeConnections({ handleType: "source", handleId: SEGMENT_IMAGE_MASK })
      .length > 0;
  const cutoutWired =
    useNodeConnections({ handleType: "source", handleId: SEGMENT_IMAGE_CUTOUT })
      .length > 0;
  const object = objectFrom(data);
  const history = useLlmHistory({
    canvasId,
    nodeId: id,
    modality: "image",
    notify: config.notify,
    onProjectVersion: (version) =>
      flow.updateNodeData(id, segmentVersionOutputs(version)),
  });
  const generation = useServerGeneration({
    nodeId: id,
    kind: "image",
    transport: config.generation,
    notify: config.notify,
    projectMedia: (_media, version) =>
      flushSync(() =>
        flow.updateNodeData(id, segmentVersionOutputs(version ?? null))
      ),
  });
  const running = generation.hasActiveBatch;
  const [runError, setRunError] = React.useState<string | null>(null);
  const modeIssue = sandbox
    ? "Runs are disabled in this demo."
    : generation.mode === "legacy"
      ? config.generation
        ? "Segment Image requires server generation. This canvas is in bridge mode."
        : "Open the synced canvas to run Segment Image from this saved copy."
      : generation.mode !== "server"
        ? "Server generation is unavailable on this canvas."
        : null;
  const historyReady =
    history.isHydrated &&
    !history.isSelecting &&
    history.unreadableReason === null;
  const modelIssue = modelAccessIssue(
    catalog,
    "image",
    SEGMENT_IMAGE_MODEL,
    SEGMENT_IMAGE_OPERATION
  );
  const readiness =
    modeIssue ??
    modelIssue ??
    (owner ? null : READ_ONLY_CANVAS_ERROR) ??
    (historyReady ? null : (history.unreadableReason ?? UPDATING_HISTORY));
  const needsAttention = generation.observers.length > 0;
  const planned =
    source && object.trim()
      ? planSegmentImage(catalog.models, source, object, llmMockEnabled())
      : null;
  const inputIssue = checkWire(wires) ?? (source === null ? NO_SOURCE : null);

  const run = async (): Promise<GenerationRunOutcome> => {
    if (readiness) {
      return { ok: false, error: readiness };
    }
    if (needsAttention) {
      return {
        ok: false,
        error: "Resolve the current run before starting another.",
      };
    }
    if (generation.modeNow() !== "server" || running) {
      return {
        ok: false,
        error: "Server generation is unavailable for a new run.",
      };
    }
    const currentWires = flow.getEdges().filter((edge) => edge.target === id);
    const issue = checkWire(currentWires);
    if (issue) {
      return { ok: false, error: issue };
    }
    const currentWire = currentWires[0];
    const currentSource = sourceFor(
      config,
      currentWire,
      currentWire && flow.getNode(currentWire.source)
    );
    const liveData = flow.getNode(id)?.data;
    if (!(currentSource && isRecord(liveData))) {
      return { ok: false, error: NO_SOURCE };
    }
    const frozenSource = { ...currentSource };
    const access = modelAccessIssue(
      $modelCatalog.get(),
      "image",
      SEGMENT_IMAGE_MODEL,
      SEGMENT_IMAGE_OPERATION
    );
    if (access) {
      return { ok: false, error: access };
    }
    const plan = planSegmentImage(
      $modelCatalog.get().models,
      frozenSource,
      objectFrom(liveData),
      llmMockEnabled()
    );
    if (!plan.ok) {
      return plan;
    }
    const ticket = generation.capture();
    try {
      if (!(await media.get(frozenSource.assetId))?.size) {
        return { ok: false, error: UNREADABLE_SOURCE };
      }
    } catch {
      return { ok: false, error: UNREADABLE_SOURCE };
    }
    if (plan.input.manifest.mock !== llmMockEnabled()) {
      return { ok: false, error: MOCK_MODE_CHANGED };
    }
    return await generation.run(
      {
        input: plan.input,
        runCount: 1,
        gen: {
          modality: "image",
          settings: {},
          modelRef: SEGMENT_IMAGE_MODEL,
          modelName: plan.modelName,
          operation: plan.operation,
          inputAssetIds: [frozenSource.assetId],
          request: plan.input,
        },
      },
      ticket
    );
  };
  const runNode = async () => {
    setRunError(null);
    const outcome = await run();
    if (
      !(outcome.ok || outcome.fromFinalizedSegmentBatch) &&
      outcome.error !== ABORTED_ERROR
    ) {
      setRunError(outcome.error ?? null);
    }
    return outcome;
  };
  useRegisterNodeRunner(id, runNode);
  const selected = history.selectedVersion;
  const pair = segmentVersionOutputs(selected);
  const state = getMediaNodeState("idle", {
    hasOutput: pair.media !== null,
    runnable: wires.length > 0,
    running,
  });
  usePublishNodeState(id, state.state);
  const versions = (history.history?.versions ?? []).map((version, index) => ({
    id: version.id,
    displayId: version.number,
    timestamp: new Date(version.finishedAt).toLocaleString(),
    tag: index === 0 ? "Latest" : undefined,
    details: versionDetailsFor(version),
  }));
  const title = useNodeName(
    id,
    SEGMENT_IMAGE_KIND,
    data,
    () => owner
  ).titleProps;
  const stop =
    owner && running
      ? () => {
          generation.stop().catch(() => undefined);
        }
      : undefined;
  return (
    <SegmentImageCard
      canRun={
        readiness === null &&
        inputIssue === null &&
        planned?.ok === true &&
        !needsAttention &&
        !running
      }
      cutoutWired={cutoutWired}
      disabled={!owner || running}
      footerLeading={
        selected && versions.length > 0 ? (
          <VersionPicker
            deleteDisabled={!owner || generation.blocksDeletion}
            deleteDisabledReason="Stop or resolve the segmentation job first."
            disabled={!owner || running || history.isSelecting}
            onChange={(value) => {
              if (typeof value === "string") {
                history.selectVersion(value).catch(() => undefined);
              }
            }}
            onDelete={(value) => {
              if (typeof value === "string") {
                history.deleteVersion(value).catch(() => undefined);
              }
            }}
            value={selected.id}
            versions={versions}
          />
        ) : null
      }
      generationStatus={generation.statusLabel}
      headerActions={<NodeCloseButton />}
      inputWired={wires.some(
        ({ targetHandle }) => targetHandle === SEGMENT_IMAGE_IN
      )}
      lifted={dragging}
      maskWired={maskWired}
      modelUnavailable={Boolean(modelIssue && !modeIssue)}
      nodeState={state.state}
      object={object}
      observers={generation.observers}
      onAcknowledge={generation.acknowledgeUncertain}
      onAction={(runId, action) => {
        setRunError(null);
        generation.action(runId, action).catch(() => undefined);
      }}
      onObjectChange={(value) => {
        setRunError(null);
        undo.record(
          "Edit object description",
          () => update({ object: value }),
          {
            scope: fieldScope(id, ["object"]),
            coalesceKey: `${id}:object`,
          }
        );
      }}
      onObjectCommit={undo.breakCoalescing}
      onRun={() => {
        runNode().catch((cause) =>
          setRunError(cause instanceof Error ? cause.message : "Run failed.")
        );
      }}
      onStop={stop}
      running={running}
      sourceName={source?.name}
      stateLabel={state.label}
      status={
        generation.stopError ??
        (runError === generation.statusLabel ? null : runError) ??
        readiness ??
        (running
          ? null
          : (inputIssue ?? (planned && !planned.ok ? planned.error : null)))
      }
      title={<Node.Title {...title} />}
    />
  );
}
