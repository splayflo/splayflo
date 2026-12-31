import type { GenerationKind, GenerationTarget } from "./generationTypes";
import { isWireRecord } from "./isWireRecord";
import { modalityOfJobId } from "./modalityOfJobId";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const HASH = /^[0-9a-f]{64}$/;
// The encoded sync document ID limit. Keep in step with sync's parseDocId.
const SYNC_DOC_ID_MAX = 512;

export function isGenerationUuid(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

export function isGenerationHash(value: unknown): value is string {
  return typeof value === "string" && HASH.test(value);
}

export function isNonemptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

export function isSafeGenerationIndex(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

export function isGenerationTime(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 8.64e15
  );
}

export function generationKindOfRunId(value: unknown): GenerationKind | null {
  if (typeof value !== "string") {
    return null;
  }
  if (value.startsWith("tj_") && isGenerationUuid(value.slice(3))) {
    return "text";
  }
  return modalityOfJobId(value);
}

/** Old OpenRouter video ids are opaque. This is an observation rule only. */
export function isOpaqueLegacyVideoId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.trim() !== "" &&
    value.length <= 512 &&
    !value.includes("\0") &&
    !/^(?:ij|vj|aj|mj|tj)_/.test(value)
  );
}

function fitsSyncDocuments(canvasId: string, nodeId: string): boolean {
  try {
    const canvas = encodeURIComponent(canvasId);
    const node = encodeURIComponent(nodeId);
    return (
      `canvas:${canvas}`.length <= SYNC_DOC_ID_MAX &&
      `llm:${canvas}:${node}`.length <= SYNC_DOC_ID_MAX
    );
  } catch {
    // A JSON string can contain a lone UTF-16 surrogate.
    return false;
  }
}

export function readGenerationTarget(
  value: Record<string, unknown>
): GenerationTarget | null {
  const { canvasId, nodeId, kind, incarnation } = value;
  if (
    !(
      isNonemptyString(canvasId) &&
      isNonemptyString(nodeId) &&
      fitsSyncDocuments(canvasId, nodeId) &&
      (kind === "text" ||
        kind === "image" ||
        kind === "video" ||
        kind === "audio" ||
        kind === "model") &&
      isWireRecord(incarnation, ["client", "clock"]) &&
      isSafeGenerationIndex(incarnation.client) &&
      isSafeGenerationIndex(incarnation.clock)
    )
  ) {
    return null;
  }
  return {
    canvasId,
    nodeId,
    kind,
    incarnation: { client: incarnation.client, clock: incarnation.clock },
  };
}
