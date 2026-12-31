import { isSameJson } from "@splayflo/sync";
import {
  decodeGenerationAck,
  digestGenerationPut,
  type GenerationAckExpectation,
  type GenerationTarget,
} from "@splayflo/wire";
import { readGenerationActionReceipt } from "./readGenerationActionReceipt";
import type {
  GenerationCommand,
  GenerationCommandReply,
  GenerationObservation,
} from "./types";

async function expectedAck(
  row: Extract<GenerationCommand, { operation: "submit" | "stop" }>
): Promise<GenerationAckExpectation | null> {
  const { firstAttempt, intent } = row;
  if (!("children" in intent)) {
    if ("recovery" in intent) {
      return null;
    }
    return {
      batchId: row.batchId,
      firstAttemptStoreId: intent.acceptedStoreId,
      runIds: intent.runs.map(({ runId }) => runId),
      digest: intent.digest,
      target: intent.target,
    };
  }
  const { canvasId, nodeId, incarnation, kind } = intent;
  return firstAttempt === null
    ? null
    : {
        batchId: row.batchId,
        firstAttemptStoreId: firstAttempt.storeId,
        runIds: intent.children.map(({ runId }) => runId),
        digest: await digestGenerationPut({
          ...intent,
          firstAttemptStoreId: firstAttempt.storeId,
        }),
        target: { canvasId, nodeId, incarnation, kind },
      };
}

function sameBatch(
  seen: GenerationObservation,
  expected: {
    batchId: string;
    digest: string;
    target: GenerationTarget;
    runIds: readonly string[];
  }
): boolean {
  return (
    seen.batchId === expected.batchId &&
    seen.digest === expected.digest &&
    isSameJson(seen.target, expected.target) &&
    isSameJson(
      seen.runs.map(({ runId }) => runId),
      expected.runIds
    )
  );
}

export function matchesGenerationObservation(
  original: GenerationObservation,
  seen: GenerationObservation
): boolean {
  return (
    seen.acceptedAt === original.acceptedAt &&
    ("recovery" in original
      ? "recovery" in seen && seen.recovery === original.recovery
      : "acceptedStoreId" in seen &&
        seen.acceptedStoreId === original.acceptedStoreId) &&
    sameBatch(seen, {
      ...original,
      runIds: original.runs.map(({ runId }) => runId),
    })
  );
}

/** A matching owner read authorizes Stop even if the accepted store cannot be identified. */
export async function confirmsGenerationStop(
  row: Extract<GenerationCommand, { operation: "stop" }>,
  value: unknown
): Promise<boolean> {
  const decoded = decodeGenerationAck(value);
  if (decoded?.status !== "existing") {
    return false;
  }
  const reply = structuredClone(decoded);
  if (reply.outcome === "recovery") {
    if ("recovery" in row.intent) {
      return matchesGenerationObservation(row.intent, reply);
    }
    const expected = await expectedAck(row);
    return (
      reply.recovery === "accepted_store_identity_unusable" &&
      expected !== null &&
      sameBatch(reply, expected) &&
      ("children" in row.intent || reply.acceptedAt === row.intent.acceptedAt)
    );
  }
  if (reply.outcome !== "accepted") {
    return false;
  }
  const expected = await expectedAck(row);
  return expected !== null && decodeGenerationAck(reply, expected) !== null;
}

/** Validate a reply against the immutable, bound command before settlement. */
export async function readGenerationCommandReply(
  row: GenerationCommand,
  value: unknown
): Promise<GenerationCommandReply | null> {
  const { firstAttempt, intent } = row;
  if (firstAttempt === null) {
    return null;
  }
  if (row.operation === "action") {
    const reply = readGenerationActionReceipt(value);
    const { commandId, runId, action } = row.action;
    return reply?.batchId === row.batchId &&
      reply.commandId === commandId &&
      reply.runId === runId &&
      reply.action === action
      ? reply
      : null;
  }
  if (row.operation === "stop") {
    const observed = decodeGenerationAck(value);
    if (observed?.status === "existing" && observed.outcome === "recovery") {
      return (observed.progress.phase === "stopping" ||
        observed.progress.phase === "finalized") &&
        (await confirmsGenerationStop(row, observed))
        ? observed
        : null;
    }
  }
  const expected = await expectedAck(row);
  if (expected === null) {
    return null;
  }
  const reply = decodeGenerationAck(value, expected);
  if (
    row.operation === "stop" &&
    reply !== null &&
    ("progress" in reply
      ? reply.progress.phase !== "stopping" &&
        reply.progress.phase !== "finalized"
      : !("children" in intent))
  ) {
    return null;
  }
  return reply;
}
