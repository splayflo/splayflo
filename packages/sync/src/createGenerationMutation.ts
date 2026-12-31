import * as Y from "yjs";
import { canvasDocId } from "./canvasDocId";
import {
  CANVAS_DELETED_KEY,
  CANVAS_META,
  CANVAS_NODES,
  HISTORY_FINALIZED_CURSOR,
  HISTORY_GENERATION_AUTHORITY,
  HISTORY_RETAINED_MEDIA,
  HISTORY_VERSIONS,
  LIST_CANVASES,
  LIST_DOC_ID,
  LIST_ENTRY_EDITED_AT_KEY,
} from "./constants";
import {
  type GenerationAudioAttachment,
  HISTORY_AUDIO_TAKE_KEY_PREFIX,
  readAttachedAudioTakes,
} from "./generationAudioTakes";
import { isGenerationHistoryRecord } from "./isGenerationHistoryRecord";
import { isGenerationHistoryVersion } from "./isGenerationHistoryVersion";
import { isRecord } from "./isRecord";
import { isSameJson } from "./isSameJson";
import { llmHistoryDocId } from "./llmHistoryDocId";
import { parseDocId } from "./parseDocId";
import { readHistoryDoc } from "./readHistoryDoc";
import { readNodeIncarnation } from "./readNodeIncarnation";
import { readRetainedHistoryMedia } from "./readRetainedHistoryMedia";
import type {
  GenerationHistoryRead,
  GenerationHistoryValidator,
  GenerationMutation,
  GenerationSyncTarget,
  SyncHistoryRecord,
} from "./types";
import { writeGenerationProjection } from "./writeGenerationProjection";
import { writeHistoryChange } from "./writeHistoryChange";
import { writeHistoryConfirmations } from "./writeHistoryConfirmations";
import { writeHistoryDoc } from "./writeHistoryDoc";
import type { WriterContext } from "./writerTypes";

type Access = {
  open: (docId: string) => { doc: Y.Doc; live: boolean } | "unreadable" | null;
  writer: WriterContext;
  storeId: string;
  personId: string;
  assertActive: () => void;
  validateHistory?: GenerationHistoryValidator;
};

function readHistory(
  doc: Y.Doc,
  target: GenerationSyncTarget,
  validate: GenerationHistoryValidator
): GenerationHistoryRead {
  let record: SyncHistoryRecord;
  try {
    record = readHistoryDoc(doc, "llm");
  } catch {
    return { kind: "unreadable" };
  }
  return validate(record) &&
    record.canvasId === target.canvasId &&
    record.nodeId === target.nodeId
    ? { kind: "present", record }
    : { kind: "unreadable" };
}

function generationDocumentIds(canvasId: string, nodeId: string) {
  if (!(canvasId.trim() && nodeId.trim())) {
    return null;
  }
  try {
    const canvas = canvasDocId(canvasId);
    const history = llmHistoryDocId(canvasId, nodeId);
    return parseDocId(canvas) && parseDocId(history)
      ? { canvas, history }
      : null;
  } catch {
    // Unpaired surrogates are valid JSON but cannot be URI-encoded.
    return null;
  }
}

/** Keeps Yjs handles internal. Domain code may hold only detached reads and bound operations. */
export function createGenerationMutation(access: Access): GenerationMutation {
  function validate(record: SyncHistoryRecord): boolean {
    return (
      isGenerationHistoryRecord(record, isGenerationHistoryVersion) &&
      (access.validateHistory?.(record) ?? true)
    );
  }

  function liveCanvas(docId: string) {
    const opened = access.open(docId);
    if (opened === "unreadable") {
      return opened;
    }
    return opened?.live &&
      opened.doc.getMap(CANVAS_META).get(CANVAS_DELETED_KEY) !== true
      ? opened.doc
      : null;
  }

  function findNode(canvasId: string, nodeId: string) {
    access.assertActive();
    const ids = generationDocumentIds(canvasId, nodeId);
    if (!ids) {
      return null;
    }
    const { canvas: docId, history: historyId } = ids;
    const doc = liveCanvas(docId);
    if (!doc || doc === "unreadable") {
      return doc;
    }
    const node = doc.getMap(CANVAS_NODES).get(nodeId);
    const incarnation = readNodeIncarnation(node);
    return node instanceof Y.Map && incarnation !== null
      ? { docId, historyId, doc, node, incarnation }
      : null;
  }

  function boundNode(target: GenerationSyncTarget) {
    const current = findNode(target.canvasId, target.nodeId);
    if (current === "unreadable") {
      return current;
    }
    return current?.incarnation.client === target.incarnation.client &&
      current.incarnation.clock === target.incarnation.clock
      ? current
      : null;
  }

  function openHistory(target: GenerationSyncTarget) {
    const current = boundNode(target);
    if (!current || current === "unreadable") {
      return current;
    }
    const docId = current.historyId;
    const history = access.open(docId);
    return history === null || history === "unreadable"
      ? history
      : { ...history, docId };
  }

  return {
    storeId: access.storeId,
    listNodeIds(canvasId) {
      access.assertActive();
      let docId: string;
      try {
        docId = canvasDocId(canvasId);
      } catch {
        return [];
      }
      const doc = liveCanvas(docId);
      return doc && doc !== "unreadable"
        ? [...doc.getMap(CANVAS_NODES).keys()]
        : [];
    },
    readNode(canvasId, nodeId) {
      const found = findNode(canvasId, nodeId);
      if (!found || found === "unreadable") {
        return null;
      }
      const { node, incarnation } = found;
      const rawData: unknown = node.get("data");
      const data: unknown =
        rawData instanceof Y.AbstractType ? rawData.toJSON() : rawData;
      const type: unknown = node.get("type");
      return {
        incarnation,
        type: typeof type === "string" ? type : null,
        data: isRecord(data) ? structuredClone(data) : null,
      };
    },
    readHistory(target) {
      const history = openHistory(target);
      if (history === "unreadable") {
        return { kind: "unreadable" };
      }
      if (!history) {
        return { kind: "target_gone" };
      }
      return history.live
        ? readHistory(history.doc, target, validate)
        : { kind: "absent" };
    },
    writeHistory(target, record, cursor) {
      const history = openHistory(target);
      if (history === "unreadable") {
        return { kind: "unreadable" };
      }
      if (!history) {
        return { kind: "target_gone" };
      }
      const { docId, doc, live } = history;
      const current = live ? readHistory(doc, target, validate) : null;
      if (current !== null && current.kind !== "present") {
        return current;
      }
      if (!validate(record)) {
        return { kind: "unreadable" };
      }
      if (
        record.canvasId !== target.canvasId ||
        record.nodeId !== target.nodeId ||
        record.schemaVersion !== 1 ||
        record.nextVersionNumber < (current?.record.nextVersionNumber ?? 1)
      ) {
        throw new Error(
          "Generation history does not match its target or counter"
        );
      }
      if (current !== null) {
        const retainedById = new Map(
          current.record.versions.map((version) => [version.id, version])
        );
        for (const version of record.versions) {
          const retained = retainedById.get(version.id);
          const valid =
            retained === undefined
              ? version.number >= current.record.nextVersionNumber
              : isSameJson(retained, version);
          if (!valid) {
            return { kind: "unreadable" };
          }
        }
      }
      const next = structuredClone(record);
      access.writer.serverWrite(docId, doc, () => {
        if (current === null) {
          writeHistoryDoc(doc, next);
        } else {
          writeHistoryChange(doc, current.record, next);
        }
        if (cursor !== undefined) {
          doc
            .getMap(HISTORY_GENERATION_AUTHORITY)
            .set(HISTORY_FINALIZED_CURSOR, cursor);
        }
      });
      writeHistoryConfirmations(access.writer, docId, "llm", doc);
      const result = readHistory(doc, target, validate);
      if (
        result.kind !== "present" ||
        (cursor !== undefined &&
          !isSameJson(cursor, result.record.lastFinalizedGenerationCursor))
      ) {
        throw new Error("Generation wrote an unreadable history");
      }
      return result;
    },
    retainHistoryMedia(target, versionId, primaryAssetId, hashes) {
      const history = openHistory(target);
      if (!history || history === "unreadable" || !history.live) {
        return false;
      }
      const { doc, docId } = history;
      const version = doc.getMap(HISTORY_VERSIONS).get(versionId);
      const media: unknown =
        version instanceof Y.Map ? version.get("media") : undefined;
      const attachment = { primaryAssetId, hashes };
      if (
        hashes.length === 0 ||
        readRetainedHistoryMedia(attachment, media).length !== hashes.length
      ) {
        return false;
      }
      const references = doc.getMap(HISTORY_RETAINED_MEDIA);
      const retained = readRetainedHistoryMedia(
        references.get(versionId),
        media
      );
      const next = [...new Set([...retained, ...hashes])];
      if (!isSameJson(retained, next)) {
        access.writer.serverWrite(docId, doc, () =>
          references.set(versionId, { primaryAssetId, hashes: next })
        );
      }
      return true;
    },
    hasHistoryAudioAttachment(target, versionId) {
      const history = openHistory(target);
      return (
        !!history &&
        history !== "unreadable" &&
        history.live &&
        history.doc.share.has(HISTORY_GENERATION_AUTHORITY) &&
        history.doc
          .getMap(HISTORY_GENERATION_AUTHORITY)
          .has(`${HISTORY_AUDIO_TAKE_KEY_PREFIX}${versionId}`)
      );
    },
    retainHistoryAudioTakes(target, world, attachment, requireExisting) {
      const history = openHistory(target);
      if (!history || history === "unreadable" || !history.live) {
        return false;
      }
      const { doc, docId } = history;
      const version = doc.getMap(HISTORY_VERSIONS).get(attachment.versionId);
      if (!(version instanceof Y.Map)) {
        return false;
      }
      const fields: Readonly<Record<string, unknown>> = {
        ...version.toJSON(),
        id: attachment.versionId,
      };
      const next: GenerationAudioAttachment = {
        ...attachment,
        canvasId: target.canvasId,
        nodeId: target.nodeId,
        incarnation: target.incarnation,
        world,
        personId: access.personId,
      };
      if (
        !readAttachedAudioTakes(next, fields, target.canvasId, target.nodeId)
      ) {
        return false;
      }
      const authority = doc.getMap(HISTORY_GENERATION_AUTHORITY);
      const key = `${HISTORY_AUDIO_TAKE_KEY_PREFIX}${attachment.versionId}`;
      const saved = authority.get(key);
      if (saved === undefined && requireExisting) {
        return false;
      }
      if (saved !== undefined) {
        const previous = readAttachedAudioTakes(
          saved,
          fields,
          target.canvasId,
          target.nodeId
        );
        const { takeSet, ...identity } = next;
        const { takeSet: _previousSet, ...previousIdentity } = isRecord(saved)
          ? saved
          : {};
        if (
          !(previous && isSameJson(identity, previousIdentity)) ||
          previous.taskId !== takeSet.taskId ||
          previous.primaryTrackId !== takeSet.primaryTrackId ||
          previous.slots.length !== takeSet.slots.length ||
          previous.slots.some((slot, index) => {
            const candidate = takeSet.slots[index];
            return (
              candidate === undefined ||
              slot.position !== candidate.position ||
              slot.trackId !== candidate.trackId ||
              slot.title !== candidate.title ||
              (slot.status === "ready" && !isSameJson(slot, candidate))
            );
          })
        ) {
          return false;
        }
      }
      const hashes = [
        ...new Set(
          next.takeSet.slots.flatMap((slot) =>
            slot.status === "ready" &&
            slot.media.assetId !== next.primaryAssetId
              ? [slot.media.assetId]
              : []
          )
        ),
      ];
      const retained = doc.getMap(HISTORY_RETAINED_MEDIA);
      const references =
        hashes.length > 0
          ? { primaryAssetId: next.primaryAssetId, hashes }
          : undefined;
      // Older media scanners recognize this compatibility index.
      if (
        !(
          isSameJson(saved, next) &&
          isSameJson(retained.get(next.versionId), references)
        )
      ) {
        access.writer.serverWrite(docId, doc, () => {
          authority.set(key, next);
          if (references) {
            retained.set(next.versionId, references);
          }
        });
      }
      return true;
    },
    writeProjection(target, projection) {
      const found = boundNode(target);
      if (!found || found === "unreadable") {
        return false;
      }
      const { docId, doc, node } = found;
      access.writer.serverWrite(docId, doc, () =>
        writeGenerationProjection(node, projection)
      );
      return true;
    },
    writeLegacyLedger(target, fields) {
      const found = boundNode(target);
      if (found === "unreadable") {
        return false;
      }
      const data: unknown = found?.node.get("data");
      if (!(found && (data instanceof Y.Map || isRecord(data)))) {
        return false;
      }
      access.writer.serverWrite(found.docId, found.doc, () => {
        const map: Y.Map<unknown> =
          data instanceof Y.Map
            ? data
            : new Y.Map<unknown>(Object.entries(data));
        if (map !== data) {
          found.node.set("data", map);
        }
        for (const [key, value] of Object.entries(fields)) {
          if (value === undefined) {
            map.delete(key);
          } else {
            map.set(key, value);
          }
        }
      });
      return true;
    },
    touchCanvas(target, editedAt) {
      if (!Number.isFinite(editedAt) || editedAt < 0) {
        throw new Error("Invalid generation edit time");
      }
      const found = boundNode(target);
      if (!found || found === "unreadable") {
        return false;
      }
      const list = access.open(LIST_DOC_ID);
      if (list === "unreadable") {
        return false;
      }
      const entry = list?.doc.getMap(LIST_CANVASES).get(target.canvasId);
      if (!(list?.live && entry instanceof Y.Map)) {
        return false;
      }
      const previous: unknown = entry.get(LIST_ENTRY_EDITED_AT_KEY);
      if (typeof previous !== "number" || previous < editedAt) {
        access.writer.serverWrite(LIST_DOC_ID, list.doc, () =>
          entry.set(LIST_ENTRY_EDITED_AT_KEY, editedAt)
        );
      }
      return true;
    },
  };
}
