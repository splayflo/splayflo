import * as Y from "yjs";
import {
  HISTORY_FIELDS,
  HISTORY_FINALIZED_CURSOR,
  HISTORY_GENERATION_AUTHORITY,
  HISTORY_RETAINED_MEDIA,
  HISTORY_VERSION_CAPS,
  HISTORY_VERSIONS,
  NUMBER_CONFIRMED_KEY,
} from "./constants";
import {
  HISTORY_AUDIO_TAKE_KEY_PREFIX,
  readAttachedAudioTakes,
} from "./generationAudioTakes";
import { isRecord } from "./isRecord";
import { readRetainedHistoryMedia } from "./readRetainedHistoryMedia";
import { resolveVersionNumbers } from "./resolveVersionNumbers";
import type {
  HistoryDocKind,
  SyncHistoryRecord,
  SyncHistoryVersion,
} from "./types";
import { withVersionSuffix } from "./withVersionSuffix";

type RawVersion = {
  id: string;
  number: number;
  confirmed: boolean;
  madeAt: number;
  /** Every field the version's map holds but `numberConfirmed`. */
  fields: Record<string, unknown>;
};

function malformed(what: string): Error {
  return new Error(`history document: ${what}`);
}

function readNumber(fields: Y.Map<unknown>, key: string): number {
  const value = fields.get(key);
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw malformed(`${key} is not a number`);
  }
  return value;
}

function readString(fields: Y.Map<unknown>, key: string): string {
  const value = fields.get(key);
  if (typeof value !== "string") {
    throw malformed(`${key} is not a string`);
  }
  return value;
}

function readVersion(
  id: string,
  value: unknown,
  kind: HistoryDocKind
): RawVersion {
  if (!(value instanceof Y.Map)) {
    throw malformed(`version ${id} is not a map`);
  }
  // toJSON hands back the values Yjs stores; a caller that edited one would
  // change the document with no update, so the record gets a deep copy.
  const json: unknown = structuredClone(value.toJSON());
  if (!isRecord(json)) {
    throw malformed(`version ${id} is not a map`);
  }
  const { [NUMBER_CONFIRMED_KEY]: confirmed, ...fields } = json;
  const number = fields.number;
  const madeAt = kind === "llm" ? fields.startedAt : fields.createdAt;
  if (typeof number !== "number" || !Number.isInteger(number) || number < 1) {
    throw malformed(`version ${id} has no whole number`);
  }
  if (typeof madeAt !== "number" || !Number.isFinite(madeAt)) {
    throw malformed(`version ${id} has no made time`);
  }
  return { id, number, confirmed: confirmed === true, madeAt, fields };
}

/** The version as the record holds it: the rule's number, an LLM media file renamed to match. */
function resolvedVersion(
  version: RawVersion,
  number: number,
  kind: HistoryDocKind
): SyncHistoryVersion {
  const media = version.fields.media;
  const renamed =
    kind === "llm" &&
    number !== version.number &&
    isRecord(media) &&
    typeof media.name === "string"
      ? { media: { ...media, name: withVersionSuffix(media.name, number) } }
      : {};
  return { ...version.fields, ...renamed, id: version.id, number };
}

/**
 * Reads a history document as every device and the server read it (spec §2):
 * every version, numbered by `resolveVersionNumbers`, the kind's cap of
 * highest numbers kept (`HISTORY_VERSION_CAPS`: 50 for `llm` and `text`, every
 * version for `chat`), newest first, the counter past the highest kept, and a
 * selection that names a kept version (an LLM or chat history's null
 * selection stays null). `numberConfirmed` is stripped before
 * anything else sees a version. Throws when the document is not a history:
 * a plain field missing or of the wrong type, a version that is not a map or
 * has no whole number or made time.
 */
export function readHistoryDoc(
  doc: Y.Doc,
  kind: HistoryDocKind
): SyncHistoryRecord {
  const fields = doc.getMap<unknown>(HISTORY_FIELDS);
  const selected = fields.get("selectedVersionId");
  if (selected !== null && typeof selected !== "string") {
    throw malformed("selectedVersionId is neither a string nor null");
  }
  const raw = [...doc.getMap<unknown>(HISTORY_VERSIONS).entries()].map(
    ([id, value]) => readVersion(id, value, kind)
  );
  const { numbers, next } = resolveVersionNumbers(
    raw,
    readNumber(fields, "nextVersionNumber")
  );
  const sorted = raw
    .map((version) =>
      resolvedVersion(version, numbers.get(version.id) ?? version.number, kind)
    )
    .sort((a, b) => b.number - a.number);
  const cap = HISTORY_VERSION_CAPS[kind];
  const kept = cap === null ? sorted : sorted.slice(0, cap);
  const retainedMedia =
    kind === "llm" && doc.share.has(HISTORY_RETAINED_MEDIA)
      ? doc.getMap(HISTORY_RETAINED_MEDIA)
      : undefined;
  const projected = retainedMedia?.size
    ? kept.map((version) => {
        const hashes = readRetainedHistoryMedia(
          retainedMedia.get(version.id),
          version.media
        );
        const { gen } = version;
        if (hashes.length === 0 || !isRecord(gen)) {
          return version;
        }
        const existing: unknown[] = Array.isArray(gen.retainedOutputAssets)
          ? gen.retainedOutputAssets
          : [];
        const assets = new Set(
          existing.flatMap((item) => (isRecord(item) ? [item.assetId] : []))
        );
        return {
          ...version,
          gen: {
            ...gen,
            retainedOutputAssets: [
              ...existing,
              ...hashes
                .filter((assetId) => !assets.has(assetId))
                .map((assetId) => ({ assetId })),
            ],
          },
        };
      })
    : kept;
  const canvasId = readString(fields, "canvasId");
  const nodeId = readString(fields, "nodeId");
  const authority =
    kind === "llm" && doc.share.has(HISTORY_GENERATION_AUTHORITY)
      ? doc.getMap(HISTORY_GENERATION_AUTHORITY)
      : undefined;
  const versions = authority?.size
    ? projected.map((version) => {
        const takeSet = readAttachedAudioTakes(
          authority.get(`${HISTORY_AUDIO_TAKE_KEY_PREFIX}${version.id}`),
          version,
          canvasId,
          nodeId
        );
        return takeSet
          ? { ...version, audioTakes: structuredClone(takeSet) }
          : version;
      })
    : projected;
  const newest = versions[0];
  const keepsSelection =
    (selected === null && (kind === "llm" || kind === "chat")) ||
    versions.some((version) => version.id === selected);
  const cursor = authority?.get(HISTORY_FINALIZED_CURSOR);
  const { batchId, number } = isRecord(cursor) ? cursor : {};
  return {
    schemaVersion: readNumber(fields, "schemaVersion"),
    canvasId,
    nodeId,
    selectedVersionId: keepsSelection ? selected : (newest?.id ?? null),
    nextVersionNumber: Math.max((newest?.number ?? 0) + 1, next),
    updatedAt: readNumber(fields, "updatedAt"),
    ...(typeof batchId === "string" &&
    typeof number === "number" &&
    Number.isSafeInteger(number) &&
    number > 0
      ? { lastFinalizedGenerationCursor: { batchId, number } }
      : {}),
    versions,
  };
}
