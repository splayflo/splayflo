import * as encoding from "lib0/encoding";
import { writeSyncStep1, writeSyncStep2 } from "y-protocols/sync";
import * as Y from "yjs";
import { CanvasReplacementRejected } from "./CanvasReplacementRejected";
import { canvasDocId } from "./canvasDocId";
import { changedListCanvasIds } from "./changedListCanvasIds";
import { chatHistoryDocId } from "./chatHistoryDocId";
import {
  CANVAS_EDGES,
  CANVAS_META,
  CANVAS_NODES,
  CANVAS_RESTORED_AT_KEY,
  CLIENT_ORIGIN,
  HISTORY_FIELDS,
  HISTORY_GENERATION_AUTHORITY,
  HISTORY_RETAINED_MEDIA,
  HISTORY_VERSIONS,
  LIST_CANVASES,
  LIST_DOC_ID,
  LIST_ENTRY_CREATED_AT_KEY,
  LIST_ENTRY_EDITED_AT_KEY,
  LIST_ENTRY_NAME_KEY,
  LIST_ENTRY_NODE_COUNT_KEY,
  SERVER_ORIGIN,
  SYNC_DOC_CACHE_MAX,
  SYNC_DOC_IDLE_MS,
  SYNC_FOLD_ROWS,
  SYNC_VERSIONS_PER_CANVAS,
  SYNC_VERSIONS_PERSON_MAX_BYTES,
} from "./constants";
import { createCanvasMutation } from "./createCanvasMutation";
import { createDocCache } from "./createDocCache";
import { createGenerationMutation } from "./createGenerationMutation";
import { describeVersionDoc } from "./describeVersionDoc";
import { docJson } from "./docJson";
import { docMediaReferences } from "./docMediaReferences";
import { HISTORY_AUDIO_TAKE_KEY_PREFIX } from "./generationAudioTakes";
import { hasLedgerEntries } from "./hasLedgerEntries";
import { historyDocIdPrefixes } from "./historyDocIdPrefixes";
import { isCanvasId } from "./isCanvasId";
import { isRecord } from "./isRecord";
import { llmHistoryDocId } from "./llmHistoryDocId";
import { loadDoc } from "./loadDoc";
import { nextRecoveredCanvasNumber } from "./nextRecoveredCanvasNumber";
import { parseDocId } from "./parseDocId";
import { parseSyncMessage } from "./parseSyncMessage";
import { protectDeliveredHistory } from "./protectDeliveredHistory";
import { recoverPortableHistoryAttachments } from "./recoverPortableHistoryAttachments";
import type {
  SharedCanvasChangeKind,
  SharedCanvasCommit,
  SharedCanvasWriteOrigin,
} from "./sharedCanvasTypes";
import { textHistoryDocId } from "./textHistoryDocId";
import type {
  DeletedBy,
  DocKind,
  ExchangeMessage,
  ExchangeReply,
  ExchangeResult,
  OfflineMark,
  ParsedDocId,
  RestoreAsNewOutcome,
  RestoreOutcome,
  RestoreRequest,
  StoredDoc,
  SyncCore,
  SyncCoreOptions,
  SyncCoreStore,
  SyncEvent,
  VersionReason,
} from "./types";
import { writeCanvasRepairs } from "./writeCanvasRepairs";
import { writeHistoryConfirmations } from "./writeHistoryConfirmations";
import { writeListRepairs } from "./writeListRepairs";
import { writeRestore } from "./writeRestore";
import type { ChangedKeys, WriterContext } from "./writerTypes";

/** What one request did, gathered while its transaction runs. */
type RequestState = {
  personId: string;
  /** Cache keys of every document the request loaded or changed. */
  touched: Set<string>;
  events: SyncEvent[];
  stored: number;
  pending: number;
  refused: { docId: string; reason: string }[];
  /** The request's offline mark; null for an unmarked request, which saves no version. */
  offline: OfflineMark | null;
  /** Versions minted, filled or re-reasoned in this transaction: no trim deletes them. */
  wroteVersions: Set<string>;
  /** Some version's bytes grew in this transaction. */
  grewBytes: boolean;
  /**
   * Document id → whether the store held live content for it when this
   * request first loaded it ("the server holds content", rule 1). Judged
   * once: an append clears `notLive`, so a second message of a document the
   * server never held would otherwise read as held.
   */
  heldAtStart: Map<string, boolean>;
  /** While the list's writers run: the names its entries held before the update. */
  listNamesBefore: Map<string, string> | null;
  /** While a marked canvas update's writers run: its canvas and the version rule 1 saved it in, if any. */
  deleting: { canvasId: string; versionId: string | null } | null;
  /** Versions rule 3 already gave their `before` rows in this request. */
  beforeFilled: Set<string>;
  sharedChanges: Map<string, Set<SharedCanvasChangeKind>>;
  replacing: string | null;
};

/** A version as the rules need it. */
type VersionTarget = {
  versionId: string;
  reason: VersionReason;
  deletedBy: DeletedBy | null;
};

/** A canvas or history document, read (`parseDocId`). */
type CanvasPartId = Exclude<ParsedDocId, { kind: "list" }>;

/** One document row of a restored version: its saved state, loaded. */
type SavedDoc = {
  docId: string;
  parsed: CanvasPartId;
  doc: Y.Doc;
};

const NOT_FOUND: RestoreOutcome = { kind: "refused", code: "not_found" };
const AS_NEW_NOT_FOUND: RestoreAsNewOutcome = {
  kind: "refused",
  code: "not_found",
};

/** What a restored canvas with no name is called before " (restored)" (spec §5). */
const UNTITLED_CANVAS_NAME = "Untitled canvas";
const UNREADABLE_GENERATION_DOCUMENT = Symbol(
  "Unreadable generation history bytes"
);

/** The same document under another canvas id: a canvas's, or the same node's history of the same kind. */
function underCanvas(
  parsed: CanvasPartId,
  canvasId: string
): { docId: string; parsed: CanvasPartId } {
  if (parsed.kind === "canvas") {
    return {
      docId: canvasDocId(canvasId),
      parsed: { kind: "canvas", canvasId },
    };
  }
  const { kind, nodeId } = parsed;
  const ids = {
    llm: llmHistoryDocId,
    text: textHistoryDocId,
    chat: chatHistoryDocId,
  } satisfies Record<typeof kind, (canvasId: string, nodeId: string) => string>;
  return {
    docId: ids[kind](canvasId, nodeId),
    parsed: { kind, canvasId, nodeId },
  };
}

/** `<name> (restored)`, or the first of `(restored 2)`, `(restored 3)`, … the list does not hold. */
function restoredCanvasName(
  canvasName: string | null,
  taken: ReadonlySet<string>
): string {
  const base = `${canvasName ?? UNTITLED_CANVAS_NAME} (restored`;
  let name = `${base})`;
  for (let number = 2; taken.has(name); number += 1) {
    name = `${base} ${number})`;
  }
  return name;
}

/** Whether a canvas node's data holds job ledger entries (`hasLedgerEntries` over its `toJSON()`). */
function holdsLedgerEntries(
  node: unknown,
  protectsGeneration: SyncCoreOptions["hasGenerationGuard"]
): boolean {
  const data: unknown = node instanceof Y.Map ? node.get("data") : undefined;
  const json: unknown = data instanceof Y.Map ? data.toJSON() : data;
  return isRecord(json) && hasLedgerEntries(json, protectsGeneration);
}

/** What a stored document is loaded from: its state, then every update after it. */
function rowsOf(stored: StoredDoc | null): Uint8Array[] {
  if (stored === null) {
    return [];
  }
  return [...(stored.state === null ? [] : [stored.state]), ...stored.updates];
}

/** The names a list's entries hold, for numbering a recovered canvas; an entry without a name gives none. */
function listedNames(canvases: Y.Map<unknown>): { name: string }[] {
  return [...canvases.values()].flatMap((entry) => {
    const name: unknown =
      entry instanceof Y.Map ? entry.get(LIST_ENTRY_NAME_KEY) : undefined;
    return typeof name === "string" ? [{ name }] : [];
  });
}

/** The names a list's entries hold, by canvas id; an entry without a name gives none. */
function namesByCanvas(canvases: Y.Map<unknown>): Map<string, string> {
  const names = new Map<string, string>();
  for (const [canvasId, entry] of canvases.entries()) {
    const name: unknown =
      entry instanceof Y.Map ? entry.get(LIST_ENTRY_NAME_KEY) : undefined;
    if (typeof name === "string") {
      names.set(canvasId, name);
    }
  }
  return names;
}

/** A document's pending parts, as bytes, for telling whether an update grew them. */
function pendingParts(doc: Y.Doc): (Uint8Array | null)[] {
  return [doc.store.pendingStructs?.update ?? null, doc.store.pendingDs];
}

function sameBytes(a: Uint8Array | null, b: Uint8Array | null): boolean {
  if (a === null || b === null) {
    return a === b;
  }
  return a.length === b.length && a.every((byte, index) => byte === b[index]);
}

function messageBytes(write: (encoder: encoding.Encoder) => void): Uint8Array {
  const encoder = encoding.createEncoder();
  write(encoder);
  return encoding.toUint8Array(encoder);
}

function requireSynchronous(value: unknown, title: string): void {
  if (
    (typeof value === "function" ||
      (typeof value === "object" && value !== null)) &&
    "then" in value &&
    typeof value.then === "function"
  ) {
    throw new Error(`${title} mutation must be synchronous`);
  }
}

/** A Yjs transaction's integrated update and affected maps, or null if it integrated nothing. */
function captureUpdate(
  doc: Y.Doc,
  run: () => void
): {
  update: Uint8Array;
  changed: ChangedKeys;
  changedParents: ReadonlyMap<unknown, readonly unknown[]>;
} | null {
  let captured: ReturnType<typeof captureUpdate> = null;
  const listener = (
    update: Uint8Array,
    _origin: unknown,
    _doc: Y.Doc,
    transaction: Y.Transaction
  ) => {
    captured = {
      update,
      changed: transaction.changed,
      changedParents: transaction.changedParentTypes,
    };
  };
  doc.on("update", listener);
  try {
    run();
  } finally {
    doc.off("update", listener);
  }
  return captured;
}

/**
 * The server's exchange core (spec §4), over any `SyncCoreStore`: SQLite on
 * the server, memory in flow's fake server. The caller fans the events out
 * and adds its world to what it answers.
 *
 * One request is one store transaction: every append, every writer's write
 * and every deletion mark commit together, and events are answered only
 * after the commit. If storing throws, every cached document the request
 * touched is dropped, so the cache never holds what the store does not, and
 * the device's resend applies everything again. Everything from loading a
 * document to storing runs without an await.
 *
 * The server's cleanup (step 4, spec §11) reads and writes documents only
 * through `read`, `remove`, `relist` and `purge`, each in one store
 * transaction, so it never leaves a stale copy in memory.
 */
export function createSyncCore(
  store: SyncCoreStore,
  options: SyncCoreOptions
): SyncCore {
  const cache = createDocCache({
    now: options.now,
    idleMs: options.idleMs ?? SYNC_DOC_IDLE_MS,
    maxDocs: options.maxDocs ?? SYNC_DOC_CACHE_MAX,
  });
  const personMaxBytes =
    options.versionsPersonMaxBytes ?? SYNC_VERSIONS_PERSON_MAX_BYTES;
  const keyOf = (personId: string, docId: string) =>
    `${personId}\u0000${docId}`;
  /**
   * Documents held in memory whose store row was absent or removed when they
   * were loaded (a SyncStep1 holds one, empty), until the core appends to
   * one. `read` and `relist` never answer them. The core's own writes are the
   * only ones that change a document's standing while it is held: a removal
   * drops it, a deletion is read from the store each time.
   */
  const notLive = new WeakSet<Y.Doc>();
  let trustedMutationOpen = false;

  const newRequest = (
    personId: string,
    offline: OfflineMark | null = null
  ): RequestState => ({
    personId,
    touched: new Set(),
    events: [],
    stored: 0,
    pending: 0,
    refused: [],
    offline,
    wroteVersions: new Set(),
    grewBytes: false,
    heldAtStart: new Map(),
    listNamesBefore: null,
    deleting: null,
    beforeFilled: new Set(),
    sharedChanges: new Map(),
    replacing: null,
  });

  /**
   * Runs fn in one store transaction. If it throws, every document the
   * request held is dropped, so memory never holds what the store does not.
   */
  function transact<T>(request: RequestState, fn: () => T, mode?: "read"): T {
    if (trustedMutationOpen) {
      throw new Error("Use the active trusted transaction's writers");
    }
    try {
      return store.transaction(fn, mode);
    } catch (error) {
      for (const key of request.touched) {
        cache.drop(key);
      }
      throw error;
    }
  }

  function trustedTransaction<T>(
    request: RequestState,
    title: string,
    write: (assertActive: () => void) => T,
    origin?: SharedCanvasCommit["origin"],
    mode?: "read"
  ): { value: T; events: SyncEvent[] } {
    if (store.isInTransaction()) {
      throw new Error(`${title} must own the outermost transaction`);
    }
    const value = transact(
      request,
      () => {
        let active = true;
        trustedMutationOpen = true;
        try {
          const assertActive = () => {
            if (!active) {
              throw new Error(`${title} transaction has ended`);
            }
          };
          const result = write(assertActive);
          requireSynchronous(result, title);
          if (origin !== undefined) {
            recordSharedChanges(request, origin, assertActive);
          }
          return result;
        } finally {
          active = false;
          trustedMutationOpen = false;
        }
      },
      mode
    );
    return { value, events: request.events };
  }

  /** The document, from the cache or loaded from its rows: the state, then every update after it. */
  function docFor(
    request: RequestState,
    docId: string,
    parsed: ParsedDocId,
    generationRead = false
  ): Y.Doc {
    const key = keyOf(request.personId, docId);
    request.touched.add(key);
    const cached = cache.get(key);
    if (cached !== undefined) {
      if (!request.heldAtStart.has(docId)) {
        request.heldAtStart.set(docId, !notLive.has(cached));
      }
      return cached;
    }
    const stored = store.load(request.personId, docId);
    let doc: Y.Doc;
    try {
      doc = loadDoc(parsed.kind, rowsOf(stored));
    } catch (cause) {
      if (
        generationRead &&
        (parsed.kind === "llm" || parsed.kind === "canvas")
      ) {
        throw UNREADABLE_GENERATION_DOCUMENT;
      }
      throw cause;
    }
    if (stored?.status !== "live") {
      notLive.add(doc);
    }
    if (!request.heldAtStart.has(docId)) {
      request.heldAtStart.set(docId, stored?.status === "live");
    }
    cache.put(key, doc);
    return doc;
  }

  /** A stored document's content, encoded as one state; null when it holds none (never written, removed or purged). */
  function storedState(
    stored: StoredDoc | null,
    kind: DocKind
  ): Uint8Array | null {
    const rows = rowsOf(stored);
    return rows.length === 0
      ? null
      : Y.encodeStateAsUpdate(loadDoc(kind, rows));
  }

  /** The canvas's list name now; null when it is not listed or has no name. */
  function listedName(request: RequestState, canvasId: string): string | null {
    const list = docFor(request, LIST_DOC_ID, { kind: "list" });
    return (
      namesByCanvas(list.getMap<unknown>(LIST_CANVASES)).get(canvasId) ?? null
    );
  }

  /**
   * The version of (the request's reconnect, the canvas) without
   * `restoredAs`, minted with the reason when there is none; then the
   * canvas's oldest versions past SYNC_VERSIONS_PER_CANVAS go, never one this
   * transaction wrote.
   */
  function versionFor(
    request: RequestState,
    offline: OfflineMark,
    canvasId: string,
    reason: VersionReason,
    deletedBy: DeletedBy | null
  ): VersionTarget {
    const { personId } = request;
    const found = store.findVersion(personId, offline.reconnectId, canvasId);
    if (found !== null) {
      request.wroteVersions.add(found.versionId);
      return found;
    }
    const versionId = crypto.randomUUID();
    store.mintVersion({
      personId,
      versionId,
      canvasId,
      reason,
      deletedBy,
      reconnectId: offline.reconnectId,
      device: offline.device,
      canvasName: store.isDeleted(personId, canvasDocId(canvasId))
        ? store.deletedName(personId, canvasId)
        : listedName(request, canvasId),
      restoredAs: null,
      restoredName: null,
      restoredSide: null,
      restoredFromReason: null,
      restoredFromDevice: null,
      createdAt: options.now(),
    });
    request.wroteVersions.add(versionId);
    store.trimVersions(
      personId,
      canvasId,
      SYNC_VERSIONS_PER_CANVAS,
      request.wroteVersions
    );
    return { versionId, reason, deletedBy };
  }

  /**
   * Saves one document row of a version, merging by side (spec §3, "Saving
   * a document row"): the `before` it holds stays, else the given one is
   * taken; its `copy` becomes the union of the one it holds and the given
   * one, both loaded into one document and encoded (never mergeUpdates,
   * spike rule 3), so an older whole copy saved second keeps the newer
   * content. Either side may be null. `describeVersionDoc` throws on a state
   * that does not decode; every state here is one this request decoded or
   * encoded, and a throw rolls the whole transaction back as a store's does.
   */
  function saveDocRow(
    request: RequestState,
    versionId: string,
    docId: string,
    kind: DocKind,
    before: Uint8Array | null,
    copy: Uint8Array | null
  ): void {
    const { personId } = request;
    const held = store.versionDoc(personId, versionId, docId);
    const savedBefore = held?.before ?? before;
    const heldCopy = held?.copy ?? null;
    let savedCopy = copy ?? heldCopy;
    if (copy !== null && heldCopy !== null) {
      savedCopy = Y.encodeStateAsUpdate(loadDoc(kind, [heldCopy, copy]));
    }
    request.wroteVersions.add(versionId);
    // A repeat that changes no side (rule 3's `before` fill in every later
    // request of a reconnect, a resent copy) saves nothing and grows nothing.
    if (
      held !== null &&
      savedBefore === held.before &&
      (copy === null || sameBytes(savedCopy, heldCopy))
    ) {
      return;
    }
    store.saveVersionDoc({
      personId,
      versionId,
      docId,
      before: savedBefore,
      copy: savedCopy,
      savedAt: options.now(),
      ...describeVersionDoc(kind, savedBefore, savedCopy),
    });
    request.grewBytes = true;
  }

  /**
   * Rule 3 (spec §3): a marked update to a document marked deleted, or under
   * a deleted canvas, is kept as the copy of the version of (reconnect,
   * canvas), with the stored content as its `before`. Nothing is stored in
   * the document. An update Yjs cannot decode is refused and saves nothing.
   */
  function keepDeletedCopy(
    request: RequestState,
    offline: OfflineMark,
    docId: string,
    parsed: Exclude<ParsedDocId, { kind: "list" }>,
    message: Uint8Array
  ): ExchangeReply {
    const sync = parseSyncMessage(message);
    if (sync.type === "step1") {
      return { docId, status: "deleted", replies: [] };
    }
    try {
      Y.applyUpdate(new Y.Doc(), sync.update);
    } catch (error) {
      request.refused.push({
        docId,
        reason: error instanceof Error ? error.message : String(error),
      });
      return { docId, status: "refused", replies: [] };
    }
    const { personId } = request;
    const { canvasId } = parsed;
    const version = versionFor(
      request,
      offline,
      canvasId,
      "deletion",
      "elsewhere"
    );
    let deletedBy = version.deletedBy;
    if (version.reason === "reconnect") {
      // Deleted elsewhere between two of this reconnect's requests.
      store.setVersionReason(
        personId,
        version.versionId,
        "deletion",
        "elsewhere"
      );
      deletedBy = "elsewhere";
    }
    saveDocRow(
      request,
      version.versionId,
      docId,
      parsed.kind,
      storedState(store.load(personId, docId), parsed.kind),
      sync.update
    );
    if (
      deletedBy === "elsewhere" &&
      !request.beforeFilled.has(version.versionId)
    ) {
      request.beforeFilled.add(version.versionId);
      const canvas = canvasDocId(canvasId);
      for (const fillId of [canvas, ...historyIdsOf(personId, canvasId)]) {
        const fillParsed = parseDocId(fillId);
        const before =
          fillParsed === null
            ? null
            : storedState(store.load(personId, fillId), fillParsed.kind);
        if (fillParsed !== null && before !== null) {
          saveDocRow(
            request,
            version.versionId,
            fillId,
            fillParsed.kind,
            before,
            null
          );
        }
      }
    }
    return { docId, status: "deleted", replies: [] };
  }

  /** Every history document id the store has for the canvas, whatever its standing. */
  function historyIdsOf(personId: string, canvasId: string): string[] {
    return historyDocIdPrefixes(canvasId).flatMap((prefix) =>
      store.docIds(personId, prefix)
    );
  }

  /** Stores one row and folds the document once it holds SYNC_FOLD_ROWS. */
  function append(
    request: RequestState,
    docId: string,
    doc: Y.Doc,
    update: Uint8Array
  ): number {
    const { seq, rowCount } = store.append(request.personId, docId, update);
    notLive.delete(doc);
    if (rowCount >= SYNC_FOLD_ROWS) {
      // The loaded document's own encoding, never mergeUpdates (spike rule
      // 3); it carries any pending parts too.
      store.fold(request.personId, docId, Y.encodeStateAsUpdate(doc), seq);
    }
    return seq;
  }

  /** A history under a deleted canvas is deleted too, even if it was never written. */
  function isDeleted(
    personId: string,
    docId: string,
    parsed: ParsedDocId
  ): boolean {
    return (
      store.isDeleted(personId, docId) ||
      (parsed.kind !== "list" &&
        parsed.kind !== "canvas" &&
        store.isDeleted(personId, canvasDocId(parsed.canvasId)))
    );
  }

  /**
   * The document while it is live, from the cache or loaded from its rows;
   * null when it is absent, deleted (or under a deleted canvas) or removed.
   * One that is not live is never held for it.
   */
  function liveDoc(
    personId: string,
    docId: string,
    parsed: ParsedDocId
  ): Y.Doc | null {
    if (isDeleted(personId, docId, parsed)) {
      return null;
    }
    const key = keyOf(personId, docId);
    const cached = cache.get(key);
    if (cached !== undefined) {
      return notLive.has(cached) ? null : cached;
    }
    const stored = store.load(personId, docId);
    if (stored?.status !== "live") {
      return null;
    }
    const doc = loadDoc(parsed.kind, rowsOf(stored));
    cache.put(key, doc);
    return doc;
  }

  function writerContext(request: RequestState): WriterContext {
    const context: WriterContext = {
      personId: request.personId,
      serverWrite(docId, doc, write) {
        const written = captureUpdate(doc, () =>
          doc.transact(write, SERVER_ORIGIN)
        );
        if (written === null) {
          return;
        }
        const seq = append(request, docId, doc, written.update);
        request.events.push({
          type: "update",
          personId: request.personId,
          docId,
          seq,
          update: written.update,
        });
        noteSharedUpdate(request, docId, doc, written.changed);
      },
      deleteCanvas(canvasId, { removeListEntry }) {
        const histories = historyIdsOf(request.personId, canvasId);
        const docIds = [canvasDocId(canvasId), ...histories];
        if (
          request.offline !== null &&
          request.deleting?.canvasId === canvasId
        ) {
          saveDeletionByDevice(
            request,
            request.offline,
            canvasId,
            request.deleting.versionId,
            histories
          );
        }
        // For a list update, the name the entry had before it; for the
        // canvas flag, the entry as the list holds it now.
        const name =
          request.listNamesBefore?.get(canvasId) ??
          listedName(request, canvasId);
        for (const { docId, seq } of store.markDeleted(
          request.personId,
          docIds,
          name
        )) {
          cache.drop(keyOf(request.personId, docId));
          request.events.push({
            type: "deleted",
            personId: request.personId,
            docId,
            seq,
          });
        }
        noteSharedChange(request, canvasId, "deleted");
        if (!removeListEntry) {
          return;
        }
        const list = docFor(request, LIST_DOC_ID, { kind: "list" });
        const canvases = list.getMap<unknown>(LIST_CANVASES);
        if (canvases.has(canvasId)) {
          context.serverWrite(LIST_DOC_ID, list, () =>
            canvases.delete(canvasId)
          );
        }
      },
      isDeleted: (docId) => store.isDeleted(request.personId, docId),
    };
    return context;
  }

  function canvasMutationFor(
    request: RequestState,
    canvasId: string,
    assertActive: () => void,
    notifyLifecycle?: () => void
  ) {
    const { personId } = request;
    return createCanvasMutation({
      canvasId,
      storeId: store.storeId(),
      writer: writerContext(request),
      assertActive,
      notifyLifecycle,
      duplicateTo(newId, title, at, initialize) {
        if (!isCanvasId(newId) || canvasId === newId) {
          return false;
        }
        const dest = canvasMutationFor(request, newId, assertActive);
        if (!dest.createCanvas(title, at)) {
          return false;
        }
        const writer = writerContext(request);
        const source = docFor(request, canvasDocId(canvasId), {
          kind: "canvas",
          canvasId,
        });
        const graph = dest.readCanvas();
        if (!graph) {
          throw new Error("Missing new canvas");
        }
        writeRestore(graph.doc, source, "canvas", at);
        initialize?.(graph.doc);
        if (!dest.writeCanvas(at)) {
          throw new Error("Canvas copy failed");
        }
        for (const docId of historyIdsOf(personId, canvasId)) {
          const parsed = parseDocId(docId);
          if (
            !parsed ||
            parsed.kind === "list" ||
            parsed.kind === "canvas" ||
            !graph.doc.getMap(CANVAS_NODES).has(parsed.nodeId)
          ) {
            continue;
          }
          if (store.load(personId, docId)?.status !== "live") {
            continue;
          }
          const original = docFor(request, docId, parsed);
          const target = underCanvas(parsed, newId);
          const doc = docFor(request, target.docId, target.parsed);
          writer.serverWrite(target.docId, doc, () => {
            writeRestore(doc, original, parsed.kind, at);
            doc.getMap(HISTORY_FIELDS).set("canvasId", newId);
          });
          writeHistoryConfirmations(writer, target.docId, parsed.kind, doc);
        }
        return true;
      },
      historyIds: () => historyIdsOf(personId, canvasId),
      applyReplacement(rows) {
        request.replacing = canvasId;
        try {
          for (const row of rows) {
            const parsed = parseDocId(row.docId);
            if (
              parsed === null ||
              (parsed.kind !== "list" && parsed.canvasId !== canvasId) ||
              parseSyncMessage(row.message).type !== "update" ||
              handle(request, row).status !== "ok"
            ) {
              throw new CanvasReplacementRejected();
            }
          }
          if (store.isDeleted(personId, canvasDocId(canvasId))) {
            throw new CanvasReplacementRejected();
          }
        } finally {
          request.replacing = null;
        }
      },
      open(docId) {
        const parsed = parseDocId(docId);
        if (!parsed || isDeleted(personId, docId, parsed)) {
          return null;
        }
        const doc = docFor(request, docId, parsed);
        return { doc, live: !notLive.has(doc) };
      },
    });
  }

  function noteSharedChange(
    request: RequestState,
    canvasId: string,
    kind: SharedCanvasChangeKind
  ) {
    if (options.sharedCanvas === undefined) {
      return;
    }
    const kinds = request.sharedChanges.get(canvasId);
    if (kinds === undefined) {
      request.sharedChanges.set(canvasId, new Set([kind]));
    } else {
      kinds.add(kind);
    }
  }

  function noteSharedUpdate(
    request: RequestState,
    docId: string,
    doc: Y.Doc,
    changed: ChangedKeys
  ) {
    if (options.sharedCanvas === undefined) {
      return;
    }
    const parsed = parseDocId(docId);
    if (parsed?.kind === "list") {
      for (const canvasId of changedListCanvasIds(
        doc.getMap(LIST_CANVASES),
        changed
      )) {
        noteSharedChange(request, canvasId, "title");
      }
    } else if (parsed !== null) {
      noteSharedChange(
        request,
        parsed.canvasId,
        parsed.kind === "canvas" ? "canvas" : "history"
      );
    }
  }

  function recordSharedChanges(
    request: RequestState,
    origin: SharedCanvasCommit["origin"],
    assertActive: () => void = () => undefined
  ) {
    const policy = options.sharedCanvas;
    if (policy === undefined) {
      return;
    }
    for (const [canvasId, changes] of [...request.sharedChanges]) {
      if (isCanvasId(canvasId)) {
        policy.commit({
          personId: request.personId,
          canvasId,
          origin,
          changes,
          mutation: canvasMutationFor(request, canvasId, assertActive),
          emit: (event) => request.events.push(event),
        });
      }
    }
  }

  /**
   * Rule 4 (spec §3), before the canvas is marked deleted: the version rule 1
   * saved the canvas document in (else the version of reconnect and canvas,
   * minted for a canvas the server never held, so its histories arriving
   * later join a version the drawer does not list, row 21) becomes a
   * deletion by the device, with a `before` row for every live history of
   * the canvas with content.
   */
  function saveDeletionByDevice(
    request: RequestState,
    offline: OfflineMark,
    canvasId: string,
    savedIn: string | null,
    histories: readonly string[]
  ): void {
    const { personId } = request;
    const versionId =
      savedIn ??
      versionFor(request, offline, canvasId, "deletion", "device").versionId;
    store.setVersionReason(personId, versionId, "deletion", "device");
    request.wroteVersions.add(versionId);
    for (const docId of histories) {
      const parsed = parseDocId(docId);
      const stored = store.load(personId, docId);
      const before =
        parsed === null || stored?.status !== "live"
          ? null
          : storedState(stored, parsed.kind);
      if (parsed !== null && before !== null) {
        saveDocRow(request, versionId, docId, parsed.kind, before, null);
      }
    }
  }

  /** The server writers run after each device update that integrated something; a writer's own update never runs one. */
  function runWriters(
    request: RequestState,
    docId: string,
    parsed: ParsedDocId,
    doc: Y.Doc,
    changed: ChangedKeys
  ): void {
    const context = writerContext(request);
    if (parsed.kind === "canvas") {
      writeCanvasRepairs(
        context,
        parsed.canvasId,
        docId,
        doc,
        changed,
        options.generationProjection
      );
    } else if (parsed.kind === "list") {
      writeListRepairs(context, doc, changed);
    } else {
      writeHistoryConfirmations(context, docId, parsed.kind, doc);
    }
  }

  function applyUpdate(
    request: RequestState,
    docId: string,
    parsed: ParsedDocId,
    update: Uint8Array,
    sharedOrigin: SharedCanvasWriteOrigin | undefined
  ): ExchangeReply {
    const doc = docFor(request, docId, parsed);
    const before = pendingParts(doc);
    const { offline } = request;
    // Rule 1: a marked change to a document the server held content for at
    // the start of this request saves the state before it (rule 2: one it
    // never held saves nothing; the list saves no version).
    const versioned =
      offline !== null &&
      parsed.kind !== "list" &&
      request.heldAtStart.get(docId) === true
        ? { offline, canvasId: parsed.canvasId, kind: parsed.kind }
        : null;
    const stateBefore = versioned === null ? null : Y.encodeStateAsUpdate(doc);
    const namesBefore =
      parsed.kind === "list"
        ? namesByCanvas(doc.getMap<unknown>(LIST_CANVASES))
        : null;
    const delivered =
      parsed.kind === "llm"
        ? options.deliveredGenerationVersions?.(
            request.personId,
            parsed.canvasId,
            parsed.nodeId
          )
        : undefined;
    let integrated: ReturnType<typeof captureUpdate>;
    let authorityRepair: Uint8Array | undefined;
    try {
      const authority =
        parsed.kind === "llm" ? doc.getMap(HISTORY_GENERATION_AUTHORITY) : null;
      const retained =
        parsed.kind === "llm" && doc.share.has(HISTORY_RETAINED_MEDIA)
          ? doc.getMap(HISTORY_RETAINED_MEDIA)
          : null;
      const trustedRoots = new Map(
        [authority, retained].flatMap((root) =>
          root
            ? [
                [root, new Map(root.entries())] satisfies [
                  Y.Map<unknown>,
                  Map<string, unknown>,
                ],
              ]
            : []
        )
      );
      const repairDelivered = delivered?.size
        ? protectDeliveredHistory(doc, delivered)
        : undefined;
      integrated = captureUpdate(doc, () =>
        Y.applyUpdate(doc, update, CLIENT_ORIGIN)
      );
      const integratedUpdate = integrated;
      const changedTrustedRoot = [...trustedRoots.keys()].some((root) =>
        integrated?.changed.has(root)
      );
      const injectedRetained =
        parsed.kind === "llm" &&
        retained === null &&
        doc.share.has(HISTORY_RETAINED_MEDIA)
          ? doc.getMap(HISTORY_RETAINED_MEDIA)
          : null;
      const versions =
        parsed.kind === "llm" ? doc.getMap(HISTORY_VERSIONS) : null;
      const changedVersions =
        versions === null ? undefined : integrated?.changed.get(versions);
      if (
        integratedUpdate !== null &&
        (changedTrustedRoot ||
          injectedRetained?.size ||
          repairDelivered ||
          changedVersions)
      ) {
        // A full refill can contain an old store's cursor alongside the only
        // surviving History edits. Keep the edits and the current store's
        // authority, publishing both changes together so no peer sees the old cursor.
        authorityRepair = captureUpdate(doc, () =>
          doc.transact(() => {
            if (parsed.kind === "llm" && versions && authority) {
              recoverPortableHistoryAttachments({
                versions,
                canvasId: parsed.canvasId,
                nodeId: parsed.nodeId,
                delivered,
                authority,
                authorityChanges: integratedUpdate.changed.get(authority),
                trustedAuthority: trustedRoots.get(authority),
                retained: retained ?? injectedRetained,
                retainedChanges: retained
                  ? (integratedUpdate.changed.get(retained) ?? [])
                  : (injectedRetained?.keys() ?? []),
                trustedRetained: retained
                  ? trustedRoots.get(retained)
                  : undefined,
              });
            }
            for (const [root, trusted] of trustedRoots) {
              for (const key of integratedUpdate.changed.get(root) ?? []) {
                if (key !== null) {
                  if (trusted.has(key)) {
                    root.set(key, trusted.get(key));
                  } else {
                    root.delete(key);
                  }
                }
              }
            }
            if (injectedRetained) {
              for (const key of injectedRetained.keys()) {
                injectedRetained.delete(key);
              }
            }
            if (authority && versions && changedVersions) {
              for (const id of changedVersions) {
                if (id !== null && !versions.has(id)) {
                  const key = `${HISTORY_AUDIO_TAKE_KEY_PREFIX}${id}`;
                  if (authority.has(key)) {
                    authority.delete(key);
                    retained?.delete(id);
                  }
                }
              }
            }
            repairDelivered?.(
              integratedUpdate.changed,
              integratedUpdate.changedParents
            );
          }, SERVER_ORIGIN)
        )?.update;
      }
    } catch (error) {
      // Yjs may have applied part of it: the next message for this document
      // reloads it from the store, inside this transaction.
      cache.drop(keyOf(request.personId, docId));
      request.refused.push({
        docId,
        reason: error instanceof Error ? error.message : String(error),
      });
      return { docId, status: "refused", replies: [] };
    }
    const grew = pendingParts(doc).some(
      (part, index) => part !== null && !sameBytes(part, before[index] ?? null)
    );
    // A pending part needs the update's own bytes, so a reload reproduces it;
    // otherwise what integrated is enough. A resend stores nothing.
    const row = grew ? update : integrated?.update;
    if (row === undefined) {
      return { docId, status: "ok", replies: [] };
    }
    const policy = options.sharedCanvas;
    if (policy !== undefined || request.replacing !== null) {
      const existed = request.heldAtStart.get(docId) === true;
      const canvasIds =
        parsed.kind === "list"
          ? integrated === null
            ? []
            : changedListCanvasIds(
                doc.getMap(LIST_CANVASES),
                integrated.changed
              )
          : [parsed.canvasId];
      const replacedListCanvasIds =
        parsed.kind === "list" && integrated !== null && namesBefore !== null
          ? [
              ...(integrated.changed.get(doc.getMap(LIST_CANVASES)) ?? []),
            ].flatMap((id) =>
              id !== null &&
              namesBefore.has(id) &&
              doc.getMap(LIST_CANVASES).has(id)
                ? [id]
                : []
            )
          : [];
      const freshCanvas =
        parsed.kind === "canvas" &&
        !existed &&
        sharedOrigin === "new_canvas" &&
        historyIdsOf(request.personId, parsed.canvasId).length === 0 &&
        listedName(request, parsed.canvasId) === null &&
        pendingParts(docFor(request, LIST_DOC_ID, { kind: "list" })).every(
          (part) => part === null
        );
      const accepted =
        request.replacing !== null
          ? !grew && canvasIds.every((id) => id === request.replacing)
          : policy?.acceptNative({
              personId: request.personId,
              storeId: store.storeId(),
              docId,
              parsed,
              origin: sharedOrigin,
              existed,
              canvasIds,
              replacedListCanvasIds,
              pending: grew,
              freshCanvas,
            });
      if (accepted === false) {
        cache.drop(keyOf(request.personId, docId));
        request.refused.push({ docId, reason: "shared_canvas_admission" });
        return { docId, status: "refused", replies: [] };
      }
    }
    const combined =
      authorityRepair === undefined
        ? row
        : Y.mergeUpdates([row, authorityRepair]);
    const seq = append(request, docId, doc, combined);
    request.stored += 1;
    request.pending += grew ? 1 : 0;
    let savedIn: string | null = null;
    if (versioned !== null) {
      savedIn = versionFor(
        request,
        versioned.offline,
        versioned.canvasId,
        "reconnect",
        null
      ).versionId;
      saveDocRow(request, savedIn, docId, versioned.kind, stateBefore, update);
    }
    if (integrated !== null) {
      noteSharedUpdate(request, docId, doc, integrated.changed);
      request.events.push({
        type: "update",
        personId: request.personId,
        docId,
        seq,
        update:
          authorityRepair === undefined
            ? integrated.update
            : Y.mergeUpdates([integrated.update, authorityRepair]),
      });
      request.listNamesBefore = namesBefore;
      request.deleting =
        offline !== null && parsed.kind === "canvas"
          ? { canvasId: parsed.canvasId, versionId: savedIn }
          : null;
      try {
        runWriters(request, docId, parsed, doc, integrated.changed);
      } finally {
        request.listNamesBefore = null;
        request.deleting = null;
      }
    }
    return { docId, status: "ok", replies: [] };
  }

  /** A document's content while it is live, as one state; null when it is not live or holds none. */
  function liveState(
    personId: string,
    docId: string,
    kind: DocKind
  ): Uint8Array | null {
    const stored = store.load(personId, docId);
    return stored?.status === "live" ? storedState(stored, kind) : null;
  }

  /**
   * The writers on restored documents (spec §5, "A live canvas", step 5):
   * the canvas repair over every wire, and each history's confirmations.
   */
  function repairRestored(
    context: WriterContext,
    restored: readonly { docId: string; parsed: CanvasPartId; target: Y.Doc }[]
  ): void {
    for (const { docId, parsed, target } of restored) {
      if (parsed.kind === "canvas") {
        const whole: ChangedKeys = new Map([
          [target.getMap<unknown>(CANVAS_NODES), new Set<string | null>()],
          [target.getMap<unknown>(CANVAS_EDGES), new Set<string | null>()],
        ]);
        writeCanvasRepairs(context, parsed.canvasId, docId, target, whole);
      } else {
        writeHistoryConfirmations(context, docId, parsed.kind, target);
      }
    }
  }

  /**
   * Restores one side of a version onto its live canvas (spec §5, "A live
   * canvas", steps 1–6), inside the caller's transaction. Every saved state
   * is decoded before anything is written, and one that does not decode
   * throws, so the transaction rolls back.
   */
  function restoreVersion(
    request: RequestState,
    ask: RestoreRequest
  ): RestoreOutcome {
    const { personId } = request;
    const { canvasId, versionId, side } = ask;
    const version = store.version(personId, versionId);
    if (version === null || version.canvasId !== canvasId) {
      return NOT_FOUND;
    }
    const canvasDoc = canvasDocId(canvasId);
    if (store.isDeleted(personId, canvasDoc)) {
      return { kind: "refused", code: "deleted" };
    }
    if (
      options.sharedCanvas?.verifyRestoreAudience({
        personId,
        storeId: store.storeId(),
        canvasId,
        audienceRevision: ask.audienceRevision,
      }) === false
    ) {
      return { kind: "refused", code: "audience_changed" };
    }
    // Step 1: the rows holding the side, read before the caps below can
    // delete the version.
    const saved = store
      .versionDocs(personId, versionId)
      .flatMap((row): SavedDoc[] => {
        const state = row[side];
        const parsed = parseDocId(row.docId);
        if (state === null || parsed === null || parsed.kind === "list") {
          return [];
        }
        return [
          { docId: row.docId, parsed, doc: loadDoc(parsed.kind, [state]) },
        ];
      });
    if (saved.length === 0) {
      return NOT_FOUND;
    }
    const canvasParsed: ParsedDocId = { kind: "canvas", canvasId };
    const savedCanvas =
      saved.find((row) => row.parsed.kind === "canvas")?.doc ?? null;
    // Step 2: never delete a card a job is running on.
    if (savedCanvas !== null) {
      const savedNodes = savedCanvas.getMap<unknown>(CANVAS_NODES);
      const live = docFor(request, canvasDoc, canvasParsed);
      for (const [nodeId, node] of live.getMap<unknown>(CANVAS_NODES)) {
        if (
          !savedNodes.has(nodeId) &&
          holdsLedgerEntries(node, options.hasGenerationGuard)
        ) {
          return { kind: "refused", code: "runs_in_progress" };
        }
      }
    }
    // Step 3: a `restore` version of the same documents, `before` each that
    // is live with content; then the canvas's cap, which may take the
    // restored version. When none is (every row a removed history), nothing
    // is overwritten, so no version is saved and the cap takes none.
    const now = options.now();
    const befores = saved.flatMap(({ docId, parsed }) => {
      const before = liveState(personId, docId, parsed.kind);
      return before === null ? [] : [{ docId, kind: parsed.kind, before }];
    });
    if (befores.length > 0) {
      const restoreId = crypto.randomUUID();
      store.mintVersion({
        personId,
        versionId: restoreId,
        canvasId,
        reason: "restore",
        deletedBy: null,
        reconnectId: null,
        device: ask.device,
        canvasName: listedName(request, canvasId),
        restoredAs: null,
        restoredName: null,
        restoredSide: side,
        restoredFromReason: version.reason,
        restoredFromDevice: version.device,
        createdAt: now,
      });
      request.wroteVersions.add(restoreId);
      for (const { docId, kind, before } of befores) {
        saveDocRow(request, restoreId, docId, kind, before, null);
      }
      store.trimVersions(
        personId,
        canvasId,
        SYNC_VERSIONS_PER_CANVAS,
        request.wroteVersions
      );
    }
    // Step 4: one server write per document; the canvas's also sets the
    // marker, so the rewrite and the marker reach a device as one update. A
    // removed history's emptied document is written, and the append makes it
    // live.
    const context = writerContext(request);
    const restored = saved.map(({ docId, parsed, doc }) => {
      const target = docFor(request, docId, parsed);
      context.serverWrite(docId, target, () => {
        writeRestore(target, doc, parsed.kind, now);
        if (parsed.kind === "canvas") {
          target.getMap<unknown>(CANVAS_META).set(CANVAS_RESTORED_AT_KEY, now);
        }
      });
      return { docId, parsed, target };
    });
    // Step 5: the writers, the canvas repair over every wire.
    repairRestored(context, restored);
    // Step 6: a listed canvas's entry; its nodeCount only from a live canvas
    // document, since an absent one reads as no cards.
    const canvas = docFor(request, canvasDoc, canvasParsed);
    const list = docFor(request, LIST_DOC_ID, { kind: "list" });
    const entry = list.getMap<unknown>(LIST_CANVASES).get(canvasId);
    if (entry instanceof Y.Map) {
      const canvasLive = store.load(personId, canvasDoc)?.status === "live";
      const nodeCount = canvas.getMap<unknown>(CANVAS_NODES).size;
      context.serverWrite(LIST_DOC_ID, list, () => {
        entry.set(LIST_ENTRY_EDITED_AT_KEY, now);
        if (canvasLive) {
          entry.set(LIST_ENTRY_NODE_COUNT_KEY, nodeCount);
        }
      });
    }
    // Last, so the restore version is counted and kept.
    if (request.grewBytes) {
      store.trimPersonVersions(personId, personMaxBytes, request.wroteVersions);
    }
    return {
      kind: "restored",
      restoredAt: savedCanvas === null ? null : now,
      canvasUpdate:
        savedCanvas === null
          ? null
          : Y.encodeStateAsUpdate(canvas, ask.stateVector),
      events: request.events,
    };
  }

  /**
   * Restores a deleted canvas as a new one (spec §5, "A deleted canvas,
   * restored as new", steps 1–6), inside the caller's transaction. Every
   * merged state is decoded before anything is written, and one that does
   * not decode throws, so the transaction rolls back.
   */
  function restoreDeletedAsNew(
    request: RequestState,
    canvasId: string
  ): RestoreAsNewOutcome {
    const { personId } = request;
    const canvasDoc = canvasDocId(canvasId);
    if (!store.isDeleted(personId, canvasDoc)) {
      return store.load(personId, canvasDoc) === null
        ? AS_NEW_NOT_FOUND
        : { kind: "refused", code: "not_deleted" };
    }
    // Step 1: newest first, restored ones included.
    const versions = store.deletionVersions(personId, canvasId);
    if (
      !versions.some((version) => version.listed && version.restoredAs === null)
    ) {
      // A repeat answers the newest earlier restore as new, or nothing.
      const repeat = versions.find((version) => version.restoredAs !== null);
      const repeatId = repeat?.restoredAs ?? null;
      const repeatName = repeat?.restoredName ?? null;
      if (
        repeatId === null ||
        repeatName === null ||
        store.isDeleted(personId, canvasDocId(repeatId))
      ) {
        return AS_NEW_NOT_FOUND;
      }
      return {
        kind: "restored",
        canvasId: repeatId,
        name: repeatName,
        events: [],
      };
    }
    // Steps 2 and 3: every before and every copy of each document, loaded
    // into one document under the new canvas id.
    const newId = crypto.randomUUID();
    const states = new Map<string, Uint8Array[]>();
    for (const { versionId } of versions) {
      for (const row of store.versionDocs(personId, versionId)) {
        const held = states.get(row.docId) ?? [];
        for (const state of [row.before, row.copy]) {
          if (state !== null) {
            held.push(state);
          }
        }
        states.set(row.docId, held);
      }
    }
    const merged = [...states].flatMap(([docId, rows]) => {
      const parsed = parseDocId(docId);
      if (parsed === null || parsed.kind === "list") {
        return [];
      }
      return [
        { ...underCanvas(parsed, newId), doc: loadDoc(parsed.kind, rows) },
      ];
    });
    const now = options.now();
    const context = writerContext(request);
    // Each written onto an empty document, so no node carries a kept key and
    // the copy's `canvas.deleted` is not carried; the append stores it as
    // the document's first row.
    const restored = merged.map(({ docId, parsed, doc }) => {
      const target = docFor(request, docId, parsed);
      context.serverWrite(docId, target, () => {
        writeRestore(target, doc, parsed.kind, now);
        if (parsed.kind !== "canvas") {
          target.getMap<unknown>(HISTORY_FIELDS).set("canvasId", newId);
        }
      });
      return { docId, parsed, target };
    });
    // Step 4.
    repairRestored(context, restored);
    // Step 5: the list entry, named from the newest version that has a name.
    const list = docFor(request, LIST_DOC_ID, { kind: "list" });
    const canvases = list.getMap<unknown>(LIST_CANVASES);
    const name = restoredCanvasName(
      versions.find((version) => version.canvasName !== null)?.canvasName ??
        null,
      new Set(listedNames(canvases).map((entry) => entry.name))
    );
    const nodeCount = docFor(request, canvasDocId(newId), {
      kind: "canvas",
      canvasId: newId,
    }).getMap<unknown>(CANVAS_NODES).size;
    context.serverWrite(LIST_DOC_ID, list, () => {
      const entry = new Y.Map<unknown>();
      canvases.set(newId, entry);
      entry.set(LIST_ENTRY_NAME_KEY, name);
      entry.set(LIST_ENTRY_CREATED_AT_KEY, now);
      entry.set(LIST_ENTRY_EDITED_AT_KEY, now);
      entry.set(LIST_ENTRY_NODE_COUNT_KEY, nodeCount);
    });
    store.setRestoredAs(
      personId,
      versions.map((version) => version.versionId),
      newId,
      name
    );
    // Step 6: no `restore` version, since nothing was overwritten.
    return { kind: "restored", canvasId: newId, name, events: request.events };
  }

  function handle(
    request: RequestState,
    { docId, message, sharedOrigin }: ExchangeMessage
  ): ExchangeReply {
    const parsed = parseDocId(docId);
    if (parsed === null) {
      throw new Error(`sync core: a malformed document id: ${docId}`);
    }
    if (isDeleted(request.personId, docId, parsed)) {
      return request.offline === null || parsed.kind === "list"
        ? { docId, status: "deleted", replies: [] }
        : keepDeletedCopy(request, request.offline, docId, parsed, message);
    }
    const sync = parseSyncMessage(message);
    if (sync.type === "update") {
      return applyUpdate(request, docId, parsed, sync.update, sharedOrigin);
    }
    const doc = docFor(request, docId, parsed);
    return {
      docId,
      status: "ok",
      replies: [
        messageBytes((encoder) =>
          writeSyncStep2(encoder, doc, sync.stateVector)
        ),
        messageBytes((encoder) => writeSyncStep1(encoder, doc)),
      ],
    };
  }

  return {
    exchange(personId, messages, offline): ExchangeResult {
      const request = newRequest(personId, offline ?? null);
      const replies = transact(request, () => {
        const answered = messages.map((message) => handle(request, message));
        // Last, so every version this request wrote is already counted and kept.
        if (request.grewBytes) {
          store.trimPersonVersions(
            personId,
            personMaxBytes,
            request.wroteVersions
          );
        }
        recordSharedChanges(request, "native");
        return answered;
      });
      return {
        replies,
        events: request.events,
        stored: request.stored,
        pending: request.pending,
        refused: request.refused,
      };
    },
    changes(personId, since, storeId, limit) {
      const page = store.changesSince(personId, since, limit);
      return {
        storeId: store.storeId(),
        headSeq: page.headSeq,
        reset: storeId !== store.storeId() || since > page.headSeq,
        docs: page.docs,
        more: page.more,
      };
    },
    read(personId, docId) {
      const parsed = parseDocId(docId);
      const doc = parsed === null ? null : liveDoc(personId, docId, parsed);
      if (doc === null) {
        return null;
      }
      return { json: docJson(doc), references: docMediaReferences(doc) };
    },
    readCanvasDirectory(personId, read, ..._syncOnly) {
      const request = newRequest(personId);
      return trustedTransaction(
        request,
        "Canvas directory",
        (assertActive) =>
          read(store.storeId(), (canvasIds) => {
            assertActive();
            const result = new Map<
              string,
              { title: string; editedAt: number | null }
            >();
            if (canvasIds?.length === 0) {
              return result;
            }
            const entries = liveDoc(personId, LIST_DOC_ID, {
              kind: "list",
            })?.getMap(LIST_CANVASES);
            if (!entries) {
              return result;
            }
            const valid = (canvasIds ?? [...entries.keys()]).filter(isCanvasId);
            const live = store.liveDocumentIds(
              personId,
              valid.map(canvasDocId)
            );
            for (const id of valid) {
              const entry = entries.get(id);
              if (!(entry instanceof Y.Map && live.has(canvasDocId(id)))) {
                continue;
              }
              const title: unknown = entry.get(LIST_ENTRY_NAME_KEY);
              const editedAt: unknown = entry.get(LIST_ENTRY_EDITED_AT_KEY);
              if (typeof title === "string") {
                result.set(id, {
                  title,
                  editedAt:
                    typeof editedAt === "number" && Number.isFinite(editedAt)
                      ? editedAt
                      : null,
                });
              }
            }
            return result;
          }),
        undefined,
        "read"
      ).value;
    },
    mutateGeneration(personId, write, ..._syncOnly) {
      const request = newRequest(personId);
      return trustedTransaction(
        request,
        "Generation",
        (assertActive) =>
          write(
            createGenerationMutation({
              open(docId) {
                const parsed = parseDocId(docId);
                if (!parsed || isDeleted(personId, docId, parsed)) {
                  return null;
                }
                try {
                  const doc = docFor(request, docId, parsed, true);
                  return { doc, live: !notLive.has(doc) };
                } catch (cause) {
                  if (cause === UNREADABLE_GENERATION_DOCUMENT) {
                    return "unreadable";
                  }
                  throw cause;
                }
              },
              storeId: store.storeId(),
              personId,
              writer: writerContext(request),
              validateHistory: options.validateGenerationHistory,
              assertActive,
            })
          ),
        "generation"
      );
    },
    mutateCanvas(personId, canvasId, write, ..._syncOnly) {
      if (!isCanvasId(canvasId)) {
        throw new Error("Invalid canvas ID");
      }
      const request = newRequest(personId);
      return trustedTransaction(request, "Canvas", (assertActive) => {
        let lifecycle = false;
        const result = write(
          canvasMutationFor(request, canvasId, assertActive, () => {
            lifecycle = true;
          })
        );
        if (lifecycle) {
          recordSharedChanges(request, "maintenance", assertActive);
        }
        return result;
      });
    },
    remove(personId, docId) {
      const parsed = parseDocId(docId);
      if (
        parsed === null ||
        parsed.kind === "list" ||
        parsed.kind === "canvas"
      ) {
        return [];
      }
      const request = newRequest(personId);
      const key = keyOf(personId, docId);
      request.touched.add(key);
      return transact(request, (): SyncEvent[] => {
        if (
          isDeleted(personId, docId, parsed) ||
          store.load(personId, docId)?.status !== "live"
        ) {
          return [];
        }
        const { seq } = store.remove(personId, docId);
        cache.drop(key);
        request.events.push({ type: "removed", personId, docId, seq });
        noteSharedChange(request, parsed.canvasId, "history");
        recordSharedChanges(request, "maintenance");
        return request.events;
      });
    },
    relist(personId, canvasIds) {
      const request = newRequest(personId);
      transact(request, () => {
        const list = docFor(request, LIST_DOC_ID, { kind: "list" });
        const canvases = list.getMap<unknown>(LIST_CANVASES);
        const found: { canvasId: string; nodeCount: number }[] = [];
        for (const canvasId of canvasIds) {
          const docId = canvasDocId(canvasId);
          const parsed = parseDocId(docId);
          const skipped =
            parsed === null ||
            canvases.has(canvasId) ||
            // An id named twice is added once.
            found.some((added) => added.canvasId === canvasId);
          const canvas = skipped ? null : liveDoc(personId, docId, parsed);
          if (canvas !== null) {
            found.push({
              canvasId,
              nodeCount: canvas.getMap<unknown>(CANVAS_NODES).size,
            });
          }
        }
        if (found.length === 0) {
          return;
        }
        let number = nextRecoveredCanvasNumber(listedNames(canvases));
        const at = options.now();
        // A server write runs no writer.
        writerContext(request).serverWrite(LIST_DOC_ID, list, () => {
          for (const { canvasId, nodeCount } of found) {
            const entry = new Y.Map<unknown>();
            canvases.set(canvasId, entry);
            entry.set(LIST_ENTRY_NAME_KEY, `Recovered canvas ${number}`);
            entry.set(LIST_ENTRY_CREATED_AT_KEY, at);
            entry.set(LIST_ENTRY_EDITED_AT_KEY, at);
            entry.set(LIST_ENTRY_NODE_COUNT_KEY, nodeCount);
            number += 1;
          }
        });
        recordSharedChanges(request, "maintenance");
      });
      return request.events;
    },
    purge(personId, docId) {
      const request = newRequest(personId);
      const key = keyOf(personId, docId);
      request.touched.add(key);
      transact(request, () => {
        if (store.isDeleted(personId, docId)) {
          store.purge(personId, docId);
          cache.drop(key);
          const parsed = parseDocId(docId);
          if (parsed?.kind === "canvas") {
            options.sharedCanvas?.purge?.({
              personId,
              storeId: store.storeId(),
              canvasId: parsed.canvasId,
            });
          }
        }
      });
    },
    sweep: () => cache.dropIdle(),
    versions: (personId, canvasId) =>
      store.transaction(() =>
        store.isDeleted(personId, canvasDocId(canvasId))
          ? []
          : store.versions(personId, canvasId)
      ),
    deletedVersions: (personId) =>
      store.transaction(() => store.deletedWithVersions(personId)),
    reconnectVersions: (personId, reconnectIds) =>
      store.transaction(() => store.reconnectVersions(personId, reconnectIds)),
    restore(personId, ask, allowed) {
      const request = newRequest(personId);
      return transact(request, () => {
        if (allowed && !allowed()) {
          return { kind: "refused", code: "not_found" };
        }
        const outcome = restoreVersion(request, ask);
        if (outcome.kind === "restored") {
          noteSharedChange(request, ask.canvasId, "canvas");
          recordSharedChanges(request, "restore");
        }
        return outcome;
      });
    },
    restoreAsNew(personId, { canvasId }, allowed, onVerifiedCopy) {
      const request = newRequest(personId);
      return transact(request, () => {
        if (allowed && !allowed()) {
          return { kind: "refused", code: "not_found" };
        }
        const result = restoreDeletedAsNew(request, canvasId);
        if (
          onVerifiedCopy &&
          result.kind === "restored" &&
          result.events.length > 0
        ) {
          const copy = canvasMutationFor(request, result.canvasId, () => {
            // Used synchronously here. The callback receives only the verified identifiers.
          });
          if (!copy.readManifest()) {
            throw new Error("Could not verify the restored canvas.");
          }
          onVerifiedCopy(result.canvasId, copy.storeId);
        }
        return result;
      });
    },
  };
}
