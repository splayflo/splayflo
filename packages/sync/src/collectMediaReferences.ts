import { isRecord } from "./isRecord";

const SHA256 = /^[0-9a-f]{64}$/;
const SHA256_PREFIX = "sha256:";

/** Legacy source IDs and canonical accepted input hashes on a History version. */
function collectGenerationInputs(
  version: Record<string, unknown>,
  found: Set<string>
): void {
  const { gen, number, startedAt } = version;
  if (
    !isRecord(gen) ||
    typeof gen.modelRef !== "string" ||
    typeof gen.operation !== "string" ||
    typeof number !== "number" ||
    !Number.isInteger(number) ||
    number < 1 ||
    typeof startedAt !== "number" ||
    !Number.isFinite(startedAt)
  ) {
    return;
  }
  if (Array.isArray(gen.inputAssetIds)) {
    for (const id of gen.inputAssetIds) {
      if (typeof id === "string" && SHA256.test(id)) {
        found.add(id);
      }
    }
  }
  if (!isRecord(gen.accepted) || gen.accepted.version !== 1) {
    return;
  }
  const accept = (value: unknown) => {
    if (typeof value !== "string" || !value.startsWith(SHA256_PREFIX)) {
      return;
    }
    const hash = value.slice(SHA256_PREFIX.length);
    if (SHA256.test(hash)) {
      found.add(hash);
    }
  };
  if (Array.isArray(gen.accepted.inputs)) {
    for (const input of gen.accepted.inputs) {
      if (
        isRecord(input) &&
        typeof input.inputKey === "string" &&
        typeof input.role === "string"
      ) {
        accept(input.sha256);
      }
    }
  }
  if (Array.isArray(gen.accepted.media)) {
    for (const media of gen.accepted.media) {
      if (isRecord(media) && typeof media.mime === "string") {
        accept(media.sha256);
      }
    }
  }
}

/**
 * Every asset id a stored value refers to: each string under an `assetId`
 * key at any depth. This finds node media, job-ledger sources, frozen
 * submit manifests and history versions. A History version also holds the
 * inputs recorded without an `assetId` in its generation provenance.
 * Flow's media cleanup pass runs it over every stored snapshot and history
 * record, even one that fails validation; the server runs it over documents
 * (`docMediaReferences`).
 */
export function collectMediaReferences(value: unknown): Set<string> {
  const found = new Set<string>();
  // A stack, not recursion: a canvas can nest deeper than a call stack likes.
  const pending: unknown[] = [value];
  while (pending.length > 0) {
    const current = pending.pop();
    if (Array.isArray(current)) {
      pending.push(...current);
      continue;
    }
    if (!isRecord(current)) {
      continue;
    }
    collectGenerationInputs(current, found);
    for (const [key, child] of Object.entries(current)) {
      if (key === "assetId" && typeof child === "string") {
        found.add(child);
      } else {
        pending.push(child);
      }
    }
  }
  return found;
}
