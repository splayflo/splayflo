import { CANVAS_NODES, readNodeIncarnation } from "@splayflo/sync";
import { type GenerationTarget, hasGenerationGuard } from "@splayflo/wire";
import { promisifyRequest } from "idb-keyval";
import * as Y from "yjs";
import { isRecord } from "@/utils/isRecord";
import { SYNC_META_STORE, SYNC_META_WORLD_KEY } from "./constants";
import { readGenerationObservation } from "./readGenerationCommand";
import { readLegacyGenerationEntries } from "./readLegacyGenerationSources";
import type { GenerationCommand, GenerationCommandReply } from "./types";

export type ExactGenerationTarget = Pick<
  GenerationTarget,
  "nodeId" | "incarnation"
>;

export function targetIncarnationMatches(
  doc: Y.Doc,
  target: ExactGenerationTarget
): boolean {
  const current = readNodeIncarnation(
    doc.getMap(CANVAS_NODES).get(target.nodeId)
  );
  return (
    current?.client === target.incarnation.client &&
    current.clock === target.incarnation.clock
  );
}

export type GenerationTargetEvidence = {
  canvasId: string;
  docs: readonly Y.Doc[];
  nodeIds?: readonly string[];
};

function isTargeted(
  evidence: GenerationTargetEvidence,
  target: GenerationTarget
) {
  return (
    target.canvasId === evidence.canvasId &&
    evidence.nodeIds?.includes(target.nodeId) !== false
  );
}

function projectionFor(node: unknown): unknown {
  const data: unknown = node instanceof Y.Map ? node.get("data") : undefined;
  return data instanceof Y.Map
    ? data.get("generation")
    : isRecord(data)
      ? data.generation
      : undefined;
}

export function hasGenerationProjectionGuard(
  evidence: GenerationTargetEvidence
): boolean {
  return evidence.docs.some((doc) =>
    [...doc.getMap(CANVAS_NODES)].some(
      ([nodeId, node]) =>
        evidence.nodeIds?.includes(nodeId) !== false &&
        hasGenerationGuard(projectionFor(node))
    )
  );
}

export function hasPendingGenerationCommand(
  command: GenerationCommand,
  evidence: GenerationTargetEvidence
): boolean {
  if (command.operation === "action") {
    return false;
  }
  const target =
    "target" in command.intent ? command.intent.target : command.intent;
  return (
    isTargeted(evidence, target) &&
    evidence.docs.some((doc) => targetIncarnationMatches(doc, target))
  );
}

/** A receipt protects its exact incarnation until a settled projection is present. */
export function hasUnprojectedGenerationReceipt(
  reply: GenerationCommandReply,
  evidence: GenerationTargetEvidence
): boolean {
  const receipt = readGenerationObservation(reply);
  if (receipt === null || !isTargeted(evidence, receipt.target)) {
    return false;
  }
  return evidence.docs.some((doc) => {
    if (!targetIncarnationMatches(doc, receipt.target)) {
      return false;
    }
    const projection = projectionFor(
      doc.getMap(CANVAS_NODES).get(receipt.target.nodeId)
    );
    if (hasGenerationGuard(projection) || !isRecord(projection)) {
      return true;
    }
    const finalized = readGenerationObservation(projection.finalized);
    if (
      finalized === null ||
      finalized.target.canvasId !== receipt.target.canvasId ||
      finalized.target.nodeId !== receipt.target.nodeId ||
      !targetIncarnationMatches(doc, finalized.target)
    ) {
      return true;
    }
    if (finalized.batchId === receipt.batchId) {
      return (
        finalized.revision < receipt.revision ||
        finalized.digest !== receipt.digest ||
        finalized.acceptedAt !== receipt.acceptedAt
      );
    }
    // The server projects the newest finalized batch by accepted time and ID.
    return (
      finalized.acceptedAt < receipt.acceptedAt ||
      (finalized.acceptedAt === receipt.acceptedAt &&
        finalized.batchId < receipt.batchId)
    );
  });
}

export async function readPendingGenerationEvidence(
  tx: IDBTransaction,
  personId: string,
  world: string | undefined,
  evidence: GenerationTargetEvidence
): Promise<boolean> {
  const rows = await readLegacyGenerationEntries(tx, personId);
  return rows.some((row) => {
    if (world !== undefined && row.world !== world) {
      return false;
    }
    if (row.kind === "command") {
      return hasPendingGenerationCommand(row.value, evidence);
    }
    return (
      row.kind === "receipt" &&
      hasUnprojectedGenerationReceipt(row.value.reply, evidence)
    );
  });
}

/** The final same-transaction check of both legacy layouts and their receipts. */
export async function readPendingGenerationTargets(
  tx: IDBTransaction,
  personId: string,
  canvasId: string,
  doc: Y.Doc,
  nodeIds?: readonly string[]
): Promise<boolean> {
  const world: unknown = await promisifyRequest(
    tx.objectStore(SYNC_META_STORE).get(SYNC_META_WORLD_KEY)
  );
  if (world !== undefined && (typeof world !== "string" || world === "")) {
    throw new Error("Unreadable generation world for this canvas");
  }
  return await readPendingGenerationEvidence(tx, personId, world, {
    canvasId,
    docs: [doc],
    nodeIds,
  });
}
