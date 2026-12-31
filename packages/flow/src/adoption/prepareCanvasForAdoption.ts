import type { HostId, ModelSummary } from "@splayflo/models";
import type { Node } from "@xyflow/react";
import { clearStaleDragFlags } from "@/canvasDoc/clearStaleDragFlags";
import type { FlowCanvasSnapshot } from "@/canvases/types";
import { migrateTargetHandleAliases } from "@/editor/components/FlowEditor/migrateTargetHandleAliases";
import { reconcileNodeSizes } from "@/editor/components/FlowEditor/reconcileNodeSizes/reconcileNodeSizes";
import { hydrateLegacyLlmCanvas } from "@/editor/hydrateLegacyLlmCanvas/hydrateLegacyLlmCanvas";
import type { FlowLlmHistoryRecord } from "@/llmHistory/types";
import { readAudioBatch } from "@/nodes/llm/video/readAudioBatch";
import { readImageBatch } from "@/nodes/llm/video/readImageBatch";
import { readModelBatch } from "@/nodes/llm/video/readModelBatch";
import { readVideoBatch } from "@/nodes/llm/video/readVideoBatch";
import type { FlowRegistry } from "@/registry/types";
import { describeUnreadableHistory } from "@/storage/local/histories/describeUnreadableHistory";
import { isReadableHistoryRecord } from "@/storage/local/histories/isReadableHistoryRecord";
import type { Read } from "@/storage/types";
import { isRecord } from "@/utils/isRecord";
import { orderParentsFirst } from "@/utils/orderParentsFirst/orderParentsFirst";
import { STRIPPED_DATA_KEYS } from "./constants";
import { prepareAdoptionHistories } from "./prepareAdoptionHistories";
import type { PreparedCanvas, RawHistoryRecords } from "./types";

type PrepareCanvasForAdoptionOptions = {
  registry: FlowRegistry<Record<string, unknown>>;
  /** The model catalog the legacy hydrate classifies by (`modelCatalogModels()`). */
  models: readonly ModelSummary[];
  defaultHost: HostId | undefined;
  /**
   * This device's id (`storage.deviceId()`), which `own` gives every batch
   * that still holds entries.
   */
  deviceId: string;
  /** `own` for a move, `strip` for an import (sync spec §7). */
  ledgers: "own" | "strip";
  /** The id the canvas is adopted under. */
  canvasId: string;
  /**
   * The id the records were stored under: `LegacyCanvas.canvasId` for a
   * move, the manifest's `canvasId` for an import.
   */
  sourceCanvasId: string;
  /** The time a history repair or seed writes. */
  now: number;
};

/** A raw LLM record read as the local kind reads its store (`readLlmHistory`). */
function readRawLlmRecord(
  records: RawHistoryRecords,
  sourceCanvasId: string,
  nodeId: string
): Read<FlowLlmHistoryRecord> {
  if (!Object.hasOwn(records.llm, nodeId)) {
    return { kind: "absent" };
  }
  const value = records.llm[nodeId];
  if (isReadableHistoryRecord("llm", value, sourceCanvasId, nodeId)) {
    return { kind: "present", value };
  }
  return {
    kind: "unreadable",
    reason: describeUnreadableHistory("llm", value, sourceCanvasId, nodeId),
  };
}

/**
 * `own`: each batch that still holds entries (`imageBatch`, `videoBatch`,
 * `modelBatch`, read as the job driver reads it) names `deviceId`, so none is left that
 * every device would drive: an open one, or a finalized one with notices,
 * which need one driver as much (sync spec §10). A ledger with no entries
 * reads as no batch and is left as it is. Legacy `jobId`/`jobIds` that read
 * as a batch are written as that batch, as `videoBatch`, and deleted.
 * `strip`: the ledger keys, `runId` and `dropActive` are deleted. Every other
 * field stays.
 */
function applyLedgerRule(
  node: Node,
  ledgers: "own" | "strip",
  deviceId: string
): Node {
  if (ledgers === "strip") {
    return {
      ...node,
      data: Object.fromEntries(
        Object.entries(node.data).filter(
          ([key]) => !STRIPPED_DATA_KEYS.has(key)
        )
      ),
    };
  }
  const { imageBatch, videoBatch, modelBatch, audioBatch } = node.data;
  const image = readImageBatch(node.data);
  const video = readVideoBatch(node.data);
  const model = readModelBatch(node.data);
  const ownsImage = isRecord(imageBatch) && image !== null;
  const ownsVideo = video !== null;
  const audio = readAudioBatch(node.data);
  const ownsAudio = isRecord(audioBatch) && audio !== null;
  const ownsModel = isRecord(modelBatch) && model !== null;
  if (!(ownsImage || ownsVideo || ownsModel || ownsAudio)) {
    return node;
  }
  const data = { ...node.data };
  if (ownsImage) {
    data.imageBatch = { ...imageBatch, deviceId };
  }
  if (ownsAudio) {
    data.audioBatch = { ...audioBatch, deviceId };
  }
  if (ownsModel) {
    data.modelBatch = { ...modelBatch, deviceId };
  }
  if (ownsVideo && isRecord(videoBatch)) {
    data.videoBatch = { ...videoBatch, deviceId };
  } else if (ownsVideo) {
    // No `videoBatch`: the reader read the legacy ids. The batch it read is
    // written in their place, so the driver reads the same entries, and the
    // ids go: a `videoBatch` is read before them, so they would be dead.
    data.videoBatch = { ...video, deviceId };
    Reflect.deleteProperty(data, "jobId");
    Reflect.deleteProperty(data, "jobIds");
  }
  return { ...node, data };
}

/**
 * A moved or imported canvas made ready for the synced kind (sync spec §7):
 * what opening it as owner runs today, run once, outside any editor, in the
 * editor's order (`FlowEditor`).
 *
 * 1. `hydrateLegacyLlmCanvas`, reading each legacy node's record from
 *    `records.llm` as the local kind's lease would: one the validator
 *    refuses, or stored for another canvas or node, reads unreadable and
 *    classifies like none.
 * 2. The nodes: `clearStaleDragFlags`, `orderParentsFirst`,
 *    `reconcileNodeSizes`, then the ledger rule (`ledgers`). The edges:
 *    `migrateTargetHandleAliases` against the hydrated nodes.
 * 3. `prepareAdoptionHistories` over the prepared nodes: each record
 *    validated, repaired and carried under `canvasId`, each text editor
 *    without a readable record seeded, every refused record listed.
 *
 * The viewport is kept. Nothing given is changed.
 */
export async function prepareCanvasForAdoption(
  snapshot: FlowCanvasSnapshot,
  records: RawHistoryRecords,
  {
    registry,
    models,
    defaultHost,
    deviceId,
    ledgers,
    canvasId,
    sourceCanvasId,
    now,
  }: PrepareCanvasForAdoptionOptions
): Promise<PreparedCanvas> {
  const hydrated = await hydrateLegacyLlmCanvas({
    nodes: snapshot.nodes,
    edges: snapshot.edges,
    models,
    defaultHost,
    isValidConnection: registry.isValidConnection,
    histories: {
      hydrate: (_kind, nodeId) =>
        Promise.resolve(readRawLlmRecord(records, sourceCanvasId, nodeId)),
    },
  });
  const nodes = reconcileNodeSizes(
    orderParentsFirst(clearStaleDragFlags(hydrated.nodes)),
    registry
  ).map((node) => applyLedgerRule(node, ledgers, deviceId));
  const { edges } = migrateTargetHandleAliases(
    hydrated.nodes,
    hydrated.edges,
    registry
  );
  return {
    snapshot: { nodes, edges, viewport: snapshot.viewport },
    ...prepareAdoptionHistories(nodes, records, {
      canvasId,
      sourceCanvasId,
      registry,
      now,
    }),
  };
}
