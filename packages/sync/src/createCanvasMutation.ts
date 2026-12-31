import * as Y from "yjs";
import { canvasDocId } from "./canvasDocId";
import { chatHistoryDocId } from "./chatHistoryDocId";
import {
  CANVAS_DELETED_KEY,
  CANVAS_META,
  CANVAS_NODES,
  HISTORY_FIELDS,
  HISTORY_VERSIONS,
  LIST_CANVASES,
  LIST_DOC_ID,
  LIST_ENTRY_CREATED_AT_KEY,
  LIST_ENTRY_EDITED_AT_KEY,
  LIST_ENTRY_NAME_KEY,
  LIST_ENTRY_NODE_COUNT_KEY,
} from "./constants";
import { docJson } from "./docJson";
import { llmHistoryDocId } from "./llmHistoryDocId";
import { loadDoc } from "./loadDoc";
import { parseDocId } from "./parseDocId";
import { readHistoryDoc } from "./readHistoryDoc";
import { readNodeIncarnation } from "./readNodeIncarnation";
import { sharedCanvasRevision } from "./sharedCanvasRevision";
import { textHistoryDocId } from "./textHistoryDocId";
import type { CanvasMutation, ExchangeMessage, HistoryDocKind } from "./types";
import { versionMapOf } from "./versionMapOf";
import { writeHistoryConfirmations } from "./writeHistoryConfirmations";
import { writeHistoryDoc } from "./writeHistoryDoc";
import type { WriterContext } from "./writerTypes";

type Access = {
  canvasId: string;
  storeId: string;
  open: (docId: string) => { doc: Y.Doc; live: boolean } | null;
  historyIds: () => readonly string[];
  applyReplacement: (rows: readonly ExchangeMessage[]) => void;
  writer: WriterContext;
  assertActive: () => void;
  notifyLifecycle?: () => void;
  duplicateTo: CanvasMutation["duplicateTo"];
};

const historyIdFor = {
  text: textHistoryDocId,
  llm: llmHistoryDocId,
  chat: chatHistoryDocId,
} satisfies Record<
  HistoryDocKind,
  (canvasId: string, nodeId: string) => string
>;

function complete(doc: Y.Doc): boolean {
  return doc.store.pendingStructs === null && doc.store.pendingDs === null;
}

/** Provides one staged graph and bound History writers to one trusted transaction. */
export function createCanvasMutation(access: Access): CanvasMutation {
  const { canvasId } = access;
  const updates: Uint8Array[] = [];
  let draft: Y.Doc | null = null;

  function listedCanvas() {
    access.assertActive();
    const docId = canvasDocId(canvasId);
    const opened = access.open(docId);
    if (
      opened === null ||
      opened.doc.getMap(CANVAS_META).get(CANVAS_DELETED_KEY) === true
    ) {
      return null;
    }
    const list = access.open(LIST_DOC_ID);
    const entry = list?.doc.getMap(LIST_CANVASES).get(canvasId);
    if (!(list?.live && entry instanceof Y.Map)) {
      return null;
    }
    const title: unknown = entry.get(LIST_ENTRY_NAME_KEY);
    return typeof title === "string"
      ? {
          docId,
          doc: opened.doc,
          list: list.doc,
          entry,
          title,
          hasGraph: opened.live,
        }
      : null;
  }

  function liveCanvas() {
    const current = listedCanvas();
    return current?.hasGraph ? current : null;
  }

  function openHistory(kind: HistoryDocKind, nodeId: string) {
    const current = liveCanvas();
    const node: unknown = current?.doc.getMap(CANVAS_NODES).get(nodeId);
    if (!(node instanceof Y.Map && readNodeIncarnation(node))) {
      return null;
    }
    let docId: string;
    try {
      docId = historyIdFor[kind](canvasId, nodeId);
    } catch {
      return null;
    }
    const opened = parseDocId(docId) === null ? null : access.open(docId);
    return opened === null ? null : { ...opened, docId, node };
  }

  return {
    storeId: access.storeId,
    duplicateTo(newId, title, at, initialize) {
      access.assertActive();
      return (
        liveCanvas() !== null &&
        access.duplicateTo(newId, title, at, initialize)
      );
    },
    createCanvas(title, at) {
      access.assertActive();
      const id = canvasDocId(canvasId);
      const canvas = access.open(id);
      const list = access.open(LIST_DOC_ID);
      if (
        !canvas ||
        canvas.live ||
        !list ||
        list.doc.getMap(LIST_CANVASES).has(canvasId)
      ) {
        return false;
      }
      access.writer.serverWrite(id, canvas.doc, () =>
        canvas.doc.getMap(CANVAS_META).set("createdAt", at)
      );
      access.writer.serverWrite(LIST_DOC_ID, list.doc, () =>
        list.doc.getMap(LIST_CANVASES).set(
          canvasId,
          new Y.Map<unknown>([
            [LIST_ENTRY_NAME_KEY, title],
            [LIST_ENTRY_CREATED_AT_KEY, at],
            [LIST_ENTRY_EDITED_AT_KEY, at],
            [LIST_ENTRY_NODE_COUNT_KEY, 0],
          ])
        )
      );
      return true;
    },
    renameCanvas(title, at) {
      const current = liveCanvas();
      if (!current) {
        return false;
      }
      access.notifyLifecycle?.();
      access.writer.serverWrite(LIST_DOC_ID, current.list, () => {
        current.entry.set(LIST_ENTRY_NAME_KEY, title);
        current.entry.set(LIST_ENTRY_EDITED_AT_KEY, at);
      });
      return true;
    },
    deleteCanvas() {
      const current = liveCanvas();
      if (!current) {
        return false;
      }
      access.notifyLifecycle?.();
      access.writer.deleteCanvas(canvasId, { removeListEntry: true });
      return true;
    },
    editNote(nodeId, change, at) {
      const h = openHistory("text", nodeId);
      if (!h || h.node.get("type") !== "textEditor") {
        return false;
      }
      const record = h.live ? readHistoryDoc(h.doc, "text") : null;
      const versions = h.doc.getMap<Y.Map<unknown>>(HISTORY_VERSIONS);
      const fields = h.doc.getMap(HISTORY_FIELDS);
      if (
        "remove" in change &&
        !record?.versions.some((v) => v.id === change.remove)
      ) {
        return false;
      }
      access.notifyLifecycle?.();
      access.writer.serverWrite(h.docId, h.doc, () => {
        if ("append" in change) {
          const id = crypto.randomUUID();
          const number = record?.nextVersionNumber ?? 1;
          if (!record) {
            fields.set("schemaVersion", 1);
            fields.set("nodeId", nodeId);
            fields.set("canvasId", canvasId);
          }
          versions.set(
            id,
            versionMapOf({
              id,
              number,
              markdown: change.append,
              createdAt: at,
              parentVersionId: record?.selectedVersionId ?? null,
              origin: change.origin ?? { type: "manual" },
            })
          );
          fields.set("selectedVersionId", id);
          fields.set("nextVersionNumber", number + 1);
        } else if (record) {
          const index = record.versions.findIndex(
            (v) => v.id === change.remove
          );
          const removed = record.versions[index];
          versions.delete(change.remove);
          for (const version of versions.values()) {
            if (version.get("parentVersionId") === change.remove) {
              version.set("parentVersionId", removed?.parentVersionId ?? null);
            }
          }
          if (record.selectedVersionId === change.remove) {
            fields.set(
              "selectedVersionId",
              record.versions[index + 1]?.id ??
                record.versions[index - 1]?.id ??
                null
            );
          }
        }
        fields.set("updatedAt", at);
      });
      writeHistoryConfirmations(access.writer, h.docId, "text", h.doc);
      return true;
    },
    removeOutputVersion(nodeId, id, next, at) {
      const h = openHistory("llm", nodeId);
      if (!h?.live) {
        return false;
      }
      const versions = h.doc.getMap(HISTORY_VERSIONS);
      if (
        !versions.has(id) ||
        (next !== null && (next === id || !versions.has(next)))
      ) {
        return false;
      }
      access.notifyLifecycle?.();
      access.writer.serverWrite(h.docId, h.doc, () => {
        versions.delete(id);
        const fields = h.doc.getMap(HISTORY_FIELDS);
        fields.set("selectedVersionId", next);
        fields.set("updatedAt", at);
      });
      writeHistoryConfirmations(access.writer, h.docId, "llm", h.doc);
      return true;
    },
    selectHistory(kind, nodeId, id, at) {
      const history = openHistory(kind, nodeId);
      if (
        kind === "chat" ||
        !history?.live ||
        !readHistoryDoc(history.doc, kind).versions.some((v) => v.id === id)
      ) {
        return false;
      }
      access.notifyLifecycle?.();
      access.writer.serverWrite(history.docId, history.doc, () => {
        const fields = history.doc.getMap("history");
        fields.set("selectedVersionId", id);
        fields.set("updatedAt", at);
      });
      return true;
    },
    readCanvasListing() {
      const current = listedCanvas();
      return current === null
        ? null
        : { title: current.title, hasGraph: current.hasGraph };
    },
    readCanvas() {
      const current = liveCanvas();
      if (current === null) {
        return null;
      }
      if (draft === null) {
        draft = loadDoc("canvas", [Y.encodeStateAsUpdate(current.doc)]);
        draft.on("update", (update: Uint8Array) => updates.push(update));
      }
      return { title: current.title, doc: draft };
    },
    readManifest() {
      const current = liveCanvas();
      if (
        current === null ||
        !complete(current.doc) ||
        !complete(current.list)
      ) {
        return null;
      }
      const histories: Record<string, string> = {};
      const nodes = current.doc.getMap(CANVAS_NODES);
      for (const docId of access.historyIds()) {
        const parsed = parseDocId(docId);
        if (
          parsed === null ||
          parsed.kind === "canvas" ||
          parsed.kind === "list" ||
          !nodes.has(parsed.nodeId)
        ) {
          continue;
        }
        const saved = access.open(docId);
        if (!saved?.live) {
          continue;
        }
        if (!complete(saved.doc)) {
          return null;
        }
        try {
          const history = readHistoryDoc(saved.doc, parsed.kind);
          if (
            history.canvasId !== canvasId ||
            history.nodeId !== parsed.nodeId
          ) {
            return null;
          }
          histories[docId] = sharedCanvasRevision(history);
        } catch {
          return null;
        }
      }
      return {
        graph: sharedCanvasRevision(docJson(current.doc)),
        listing: sharedCanvasRevision(current.entry.toJSON()),
        histories,
      };
    },
    writeCanvas(editedAt, announceGraph) {
      const current = liveCanvas();
      if (current === null || draft === null) {
        return false;
      }
      if (updates.length === 0) {
        return true;
      }
      if (!Number.isFinite(editedAt) || editedAt < 0) {
        throw new Error("Invalid canvas edit time");
      }
      if (announceGraph) {
        access.notifyLifecycle?.();
      }
      const update = Y.mergeUpdates(updates);
      access.writer.serverWrite(current.docId, current.doc, () => {
        Y.applyUpdate(current.doc, update);
      });
      updates.length = 0;
      const count = current.doc.getMap(CANVAS_NODES).size;
      const at: unknown = current.entry.get(LIST_ENTRY_EDITED_AT_KEY);
      access.writer.serverWrite(LIST_DOC_ID, current.list, () => {
        if (typeof at !== "number" || at < editedAt) {
          current.entry.set(LIST_ENTRY_EDITED_AT_KEY, editedAt);
        }
        if (current.entry.get(LIST_ENTRY_NODE_COUNT_KEY) !== count) {
          current.entry.set(LIST_ENTRY_NODE_COUNT_KEY, count);
        }
      });
      return true;
    },
    readHistory(kind, nodeId) {
      const history = openHistory(kind, nodeId);
      if (history === null) {
        return { kind: "target_gone" };
      }
      if (!history.live) {
        return { kind: "absent" };
      }
      try {
        const record = readHistoryDoc(history.doc, kind);
        return record.canvasId === canvasId && record.nodeId === nodeId
          ? { kind: "present", record }
          : { kind: "unreadable" };
      } catch {
        return { kind: "unreadable" };
      }
    },
    writeTextHistory(nodeId, record) {
      return this.writeImportedHistory("text", nodeId, record);
    },
    appendChatVersion(nodeId, version, at) {
      const h = openHistory("chat", nodeId);
      if (!h || h.node.get("type") !== "chat") {
        return false;
      }
      const base = h.live ? readHistoryDoc(h.doc, "chat") : null;
      if (
        version.number !== (base?.nextVersionNumber ?? 1) ||
        base?.versions.some((v) => v.id === version.id)
      ) {
        return false;
      }
      access.notifyLifecycle?.();
      access.writer.serverWrite(h.docId, h.doc, () => {
        const fields = h.doc.getMap(HISTORY_FIELDS);
        if (!base) {
          fields.set("canvasId", canvasId);
          fields.set("nodeId", nodeId);
          fields.set("schemaVersion", 1);
          fields.set("selectedVersionId", null);
        }
        h.doc.getMap(HISTORY_VERSIONS).set(version.id, versionMapOf(version));
        fields.set("nextVersionNumber", version.number + 1);
        fields.set("updatedAt", at);
      });
      writeHistoryConfirmations(access.writer, h.docId, "chat", h.doc);
      return true;
    },
    writeImportedHistory(kind, nodeId, record) {
      const history = openHistory(kind, nodeId);
      if (
        history === null ||
        history.live ||
        (kind === "text" && history.node.get("type") !== "textEditor") ||
        (kind === "chat" && history.node.get("type") !== "chat") ||
        (kind === "llm" &&
          ![
            "llmText",
            "llmImage",
            "llmVideo",
            "llmAudio",
            "imageUpscale",
            "captureFrame",
            "segmentImage",
            "videoUpscale",
            "model3d",
            "replace",
          ].includes(String(history.node.get("type")))) ||
        record.canvasId !== canvasId ||
        record.nodeId !== nodeId ||
        record.schemaVersion !== 1
      ) {
        return false;
      }
      const next = structuredClone(record);
      const { docId, doc } = history;
      access.writer.serverWrite(docId, doc, () => writeHistoryDoc(doc, next));
      // Check the structural record before confirming numbers and selection.
      readHistoryDoc(doc, kind);
      writeHistoryConfirmations(access.writer, docId, kind, doc);
      return true;
    },
    applyReplacement(rows) {
      access.assertActive();
      if (updates.length > 0) {
        throw new Error("Cannot replace a staged canvas");
      }
      draft?.destroy();
      draft = null;
      access.applyReplacement(rows);
    },
  };
}
