import { canvasDocId } from "./canvasDocId";
import { SYNC_VERSIONS_KEEP_MS, SYNC_VERSIONS_KEEP_NEWEST } from "./constants";
import { isListedDeletionVersion } from "./isListedDeletionVersion";
import { parseDocId } from "./parseDocId";
import type {
  ChangedDoc,
  DeletionVersion,
  DocStatus,
  SyncCoreStore,
  VersionDocRow,
  VersionRow,
  VersionRowCursor,
} from "./types";

type DocRow = {
  state: Uint8Array | null;
  rowCount: number;
  lastSeq: number;
  deletedAt: number | null;
  purgedAt: number | null;
  removedAt: number | null;
  /** The canvas's list name when it was marked deleted; canvas rows only. */
  deletedName: string | null;
};

type MemoryState = {
  heads: Map<string, number>;
  docs: Map<string, Map<string, DocRow>>;
  /** Per person, every stored update in seq order. */
  updates: Map<string, { seq: number; docId: string; update: Uint8Array }[]>;
  /** Per person, each saved version by id. */
  versions: Map<string, Map<string, VersionRow>>;
  /** Per person, each version's document rows, keyed `${versionId}\u0000${docId}`. */
  versionDocs: Map<string, Map<string, VersionDocRow>>;
};

/** Newest first, by (createdAt, versionId) descending. */
function newestFirst(a: VersionRow, b: VersionRow): number {
  if (a.createdAt !== b.createdAt) {
    return b.createdAt - a.createdAt;
  }
  return compareText(b.versionId, a.versionId);
}

function compareText(a: string, b: string): number {
  if (a === b) {
    return 0;
  }
  return a < b ? -1 : 1;
}

/** A row's copy, so no caller holds the store's own arrays. */
function copyRow(row: VersionDocRow): VersionDocRow {
  return { ...row, references: [...row.references] };
}

/**
 * The core's store in memory: the exchange core's tests, and flow's fake
 * server (step 2). It keeps the SQLite store's contract
 * (`describeSyncCoreStoreContract`), a transaction included: a throw inside
 * one puts every map back as it was. `remove` and `purge` clear a document's
 * state and rows as the SQLite store's do, and a removed document reads
 * `removed` until its next append.
 */
export function createMemorySyncStore(options: {
  now: () => number;
  storeId?: string;
}): SyncCoreStore {
  const storeId = options.storeId ?? crypto.randomUUID();
  let state: MemoryState = {
    heads: new Map(),
    docs: new Map(),
    updates: new Map(),
    versions: new Map(),
    versionDocs: new Map(),
  };
  let inTransaction = false;

  const docsOf = (personId: string): Map<string, DocRow> => {
    const docs = state.docs.get(personId) ?? new Map<string, DocRow>();
    state.docs.set(personId, docs);
    return docs;
  };
  const nextSeq = (personId: string): number => {
    const seq = (state.heads.get(personId) ?? 0) + 1;
    state.heads.set(personId, seq);
    return seq;
  };
  const statusOf = (row: DocRow): DocStatus => {
    if (row.deletedAt !== null) {
      return "deleted";
    }
    return row.removedAt === null ? "live" : "removed";
  };
  /** Drops every stored update of the document and empties its state. */
  const clearContent = (personId: string, docId: string, row: DocRow) => {
    state.updates.set(
      personId,
      (state.updates.get(personId) ?? []).filter(
        (stored) => stored.docId !== docId
      )
    );
    return { ...row, state: null, rowCount: 0 };
  };
  /** A write under an id no document can have throws, as the SQLite store's does. */
  const checkId = (docId: string): void => {
    if (parseDocId(docId) === null) {
      throw new Error(`sync store: a malformed document id: ${docId}`);
    }
  };

  const versionsOf = (personId: string): Map<string, VersionRow> => {
    const versions =
      state.versions.get(personId) ?? new Map<string, VersionRow>();
    state.versions.set(personId, versions);
    return versions;
  };
  const versionDocsOf = (personId: string): Map<string, VersionDocRow> => {
    const rows =
      state.versionDocs.get(personId) ?? new Map<string, VersionDocRow>();
    state.versionDocs.set(personId, rows);
    return rows;
  };
  const docKey = (versionId: string, docId: string) =>
    `${versionId}\u0000${docId}`;
  /** The version's rows, by docId. */
  const rowsOf = (personId: string, versionId: string): VersionDocRow[] =>
    [...(state.versionDocs.get(personId)?.values() ?? [])]
      .filter((row) => row.versionId === versionId)
      .sort((a, b) => compareText(a.docId, b.docId));
  /** Deletes the versions and their rows. */
  const deleteVersions = (personId: string, versionIds: readonly string[]) => {
    const versions = versionsOf(personId);
    const rows = versionDocsOf(personId);
    const gone = new Set(versionIds);
    for (const versionId of gone) {
      versions.delete(versionId);
    }
    for (const [key, row] of rows) {
      if (gone.has(row.versionId)) {
        rows.delete(key);
      }
    }
    return gone.size;
  };
  const isCanvasDeleted = (personId: string, canvasId: string) =>
    (state.docs.get(personId)?.get(canvasDocId(canvasId))?.deletedAt ??
      null) !== null;
  const isListed = (version: VersionRow): boolean =>
    isListedDeletionVersion(
      version.deletedBy,
      rowsOf(version.personId, version.versionId).map((row) => ({
        docId: row.docId,
        beforeVector: row.beforeVector,
        copyVector: row.copyVector,
        copyDeleted: row.copyDeleted,
        hasBefore: row.before !== null,
        hasCopy: row.copy !== null,
      })),
      canvasDocId(version.canvasId)
    );
  const deletionVersion = (version: VersionRow): DeletionVersion => ({
    versionId: version.versionId,
    deletedBy: version.deletedBy,
    device: version.device,
    canvasName: version.canvasName,
    restoredAs: version.restoredAs,
    restoredName: version.restoredName,
    createdAt: version.createdAt,
    listed: isListed(version),
  });
  /** The person's versions, newest first. */
  const sortedVersions = (personId: string): VersionRow[] =>
    [...(state.versions.get(personId)?.values() ?? [])].sort(newestFirst);
  const isAfter = (row: VersionDocRow, after: VersionRowCursor): boolean => {
    if (row.savedAt !== after.savedAt) {
      return row.savedAt > after.savedAt;
    }
    if (row.versionId !== after.versionId) {
      return row.versionId > after.versionId;
    }
    return row.docId > after.docId;
  };

  return {
    storeId: () => storeId,
    liveDocumentIds(personId, docIds) {
      const docs = state.docs.get(personId);
      return new Set(
        docIds.filter((id) => {
          const row = docs?.get(id);
          return row !== undefined && statusOf(row) === "live";
        })
      );
    },
    load(personId, docId) {
      const row = state.docs.get(personId)?.get(docId);
      if (row === undefined) {
        return null;
      }
      return {
        state: row.state,
        updates: (state.updates.get(personId) ?? [])
          .filter((stored) => stored.docId === docId)
          .map((stored) => stored.update),
        status: statusOf(row),
      };
    },
    isDeleted: (personId, docId) =>
      (state.docs.get(personId)?.get(docId)?.deletedAt ?? null) !== null,
    isInTransaction: () => inTransaction,
    transaction(fn) {
      if (inTransaction) {
        return fn();
      }
      const before = structuredClone(state);
      inTransaction = true;
      try {
        return fn();
      } catch (error) {
        state = before;
        throw error;
      } finally {
        inTransaction = false;
      }
    },
    append(personId, docId, update) {
      checkId(docId);
      const seq = nextSeq(personId);
      const updates = state.updates.get(personId) ?? [];
      updates.push({ seq, docId, update });
      state.updates.set(personId, updates);
      const docs = docsOf(personId);
      const row = docs.get(docId) ?? {
        state: null,
        rowCount: 0,
        lastSeq: 0,
        deletedAt: null,
        purgedAt: null,
        removedAt: null,
        deletedName: null,
      };
      // A removed history starts afresh from this append.
      const next = {
        ...row,
        rowCount: row.rowCount + 1,
        lastSeq: seq,
        removedAt: null,
      };
      docs.set(docId, next);
      return { seq, rowCount: next.rowCount };
    },
    fold(personId, docId, folded, throughSeq) {
      const kept = (state.updates.get(personId) ?? []).filter(
        (stored) => stored.docId !== docId || stored.seq > throughSeq
      );
      state.updates.set(personId, kept);
      const docs = docsOf(personId);
      const row = docs.get(docId);
      if (row !== undefined) {
        docs.set(docId, {
          ...row,
          state: folded,
          rowCount: kept.filter((stored) => stored.docId === docId).length,
        });
      }
    },
    markDeleted(personId, docIds, name) {
      const docs = docsOf(personId);
      const marked: { docId: string; seq: number }[] = [];
      // Every id is checked before any is marked, as SQLite stores nothing on a throw.
      for (const docId of docIds) {
        checkId(docId);
      }
      for (const docId of docIds) {
        const row = docs.get(docId);
        if (row !== undefined && row.deletedAt !== null) {
          continue;
        }
        const seq = nextSeq(personId);
        docs.set(docId, {
          state: row?.state ?? null,
          rowCount: row?.rowCount ?? 0,
          lastSeq: seq,
          deletedAt: options.now(),
          purgedAt: row?.purgedAt ?? null,
          removedAt: row?.removedAt ?? null,
          deletedName:
            parseDocId(docId)?.kind === "canvas" ? (name ?? null) : null,
        });
        marked.push({ docId, seq });
      }
      return marked;
    },
    deletedName(personId, canvasId) {
      const row = state.docs.get(personId)?.get(canvasDocId(canvasId));
      return row === undefined || row.deletedAt === null
        ? null
        : row.deletedName;
    },
    purge(personId, docId) {
      const row = state.docs.get(personId)?.get(docId);
      if (row === undefined || row.deletedAt === null) {
        throw new Error(
          `sync store: purge of a document not deleted: ${docId}`
        );
      }
      docsOf(personId).set(docId, {
        ...clearContent(personId, docId, row),
        purgedAt: row.purgedAt ?? options.now(),
      });
    },
    remove(personId, docId) {
      const row = state.docs.get(personId)?.get(docId);
      if (row === undefined || statusOf(row) !== "live") {
        throw new Error(`sync store: remove of a document not live: ${docId}`);
      }
      const seq = nextSeq(personId);
      docsOf(personId).set(docId, {
        ...clearContent(personId, docId, row),
        lastSeq: seq,
        removedAt: options.now(),
      });
      return { seq };
    },
    docIds: (personId, prefix) =>
      [...(state.docs.get(personId)?.keys() ?? [])].filter((docId) =>
        docId.startsWith(prefix)
      ),
    people: () =>
      [...state.docs]
        .filter(([, docs]) => docs.has("list"))
        .map(([personId]) => personId)
        .sort(),
    changesSince(personId, since, limit) {
      const changed: ChangedDoc[] = [...(state.docs.get(personId) ?? [])]
        .filter(([, row]) => row.lastSeq > since)
        .map(([docId, row]) => ({
          docId,
          lastSeq: row.lastSeq,
          status: statusOf(row),
        }))
        .sort((a, b) => a.lastSeq - b.lastSeq);
      return {
        headSeq: state.heads.get(personId) ?? 0,
        docs: changed.slice(0, limit),
        more: changed.length > limit,
      };
    },
    version(personId, versionId) {
      const version = state.versions.get(personId)?.get(versionId);
      return version === undefined ? null : { ...version };
    },
    findVersion(personId, reconnectId, canvasId) {
      const found = sortedVersions(personId)
        .reverse()
        .find(
          (version) =>
            version.reconnectId === reconnectId &&
            version.canvasId === canvasId &&
            version.restoredAs === null
        );
      return found === undefined ? null : { ...found };
    },
    mintVersion(version) {
      const versions = versionsOf(version.personId);
      if (versions.has(version.versionId)) {
        throw new Error(
          `sync store: a version minted twice: ${version.versionId}`
        );
      }
      versions.set(version.versionId, { ...version, bytes: 0 });
    },
    setVersionReason(personId, versionId, reason, deletedBy) {
      const version = state.versions.get(personId)?.get(versionId);
      if (version !== undefined) {
        versionsOf(personId).set(versionId, { ...version, reason, deletedBy });
      }
    },
    versionDoc(personId, versionId, docId) {
      const row = state.versionDocs
        .get(personId)
        ?.get(docKey(versionId, docId));
      return row === undefined ? null : copyRow(row);
    },
    saveVersionDoc(row) {
      const version = state.versions.get(row.personId)?.get(row.versionId);
      if (version === undefined) {
        throw new Error(
          `sync store: a document row for a version the person does not have: ${row.versionId}`
        );
      }
      versionDocsOf(row.personId).set(
        docKey(row.versionId, row.docId),
        copyRow(row)
      );
      const bytes = rowsOf(row.personId, row.versionId).reduce(
        (sum, saved) =>
          sum + (saved.before?.length ?? 0) + (saved.copy?.length ?? 0),
        0
      );
      versionsOf(row.personId).set(row.versionId, { ...version, bytes });
    },
    trimVersions(personId, canvasId, keep, keepVersionIds) {
      const gone = sortedVersions(personId)
        .filter((version) => version.canvasId === canvasId)
        .slice(keep)
        .filter((version) => !keepVersionIds.has(version.versionId))
        .map((version) => version.versionId);
      return deleteVersions(personId, gone);
    },
    trimPersonVersions(personId, maxBytes, keepVersionIds) {
      // Oldest first, the kept ones never among them.
      const candidates = sortedVersions(personId)
        .reverse()
        .filter((version) => !keepVersionIds.has(version.versionId));
      let total = sortedVersions(personId).reduce(
        (sum, version) => sum + version.bytes,
        0
      );
      const gone: string[] = [];
      for (const version of candidates) {
        if (total <= maxBytes) {
          break;
        }
        gone.push(version.versionId);
        total -= version.bytes;
      }
      return deleteVersions(personId, gone);
    },
    versions: (personId, canvasId) =>
      sortedVersions(personId)
        .filter(
          (version) =>
            version.canvasId === canvasId && version.reason !== "deletion"
        )
        .map((version) => ({
          versionId: version.versionId,
          reason: version.reason,
          device: version.device,
          createdAt: version.createdAt,
          restoredSide: version.restoredSide,
          restoredFromReason: version.restoredFromReason,
          restoredFromDevice: version.restoredFromDevice,
          docs: rowsOf(personId, version.versionId).map((row) => ({
            docId: row.docId,
            hasBefore: row.before !== null,
            hasCopy: row.copy !== null,
            beforeCards: row.beforeCards,
            copyCards: row.copyCards,
          })),
        })),
    reconnectVersions(personId, reconnectIds) {
      const canvases = new Map<string, Set<string>>();
      const deleted = new Map<string, Set<string>>();
      const asked = new Set(reconnectIds);
      for (const version of sortedVersions(personId)) {
        if (version.reconnectId === null || !asked.has(version.reconnectId)) {
          continue;
        }
        const live = !isCanvasDeleted(personId, version.canvasId);
        let into: Map<string, Set<string>> | null = null;
        if (live && version.reason === "reconnect") {
          into = canvases;
        } else if (
          !live &&
          version.reason === "deletion" &&
          version.deletedBy === "elsewhere" &&
          version.restoredAs === null &&
          isListed(version)
        ) {
          into = deleted;
        }
        if (into !== null) {
          const ids = into.get(version.canvasId) ?? new Set<string>();
          ids.add(version.reconnectId);
          into.set(version.canvasId, ids);
        }
      }
      const entries = (found: Map<string, Set<string>>) =>
        [...found]
          .sort(([a], [b]) => compareText(a, b))
          .map(([canvasId, ids]) => ({
            canvasId,
            reconnectIds: reconnectIds.filter(
              (id, index) => ids.has(id) && reconnectIds.indexOf(id) === index
            ),
          }));
      return { canvases: entries(canvases), deleted: entries(deleted) };
    },
    deletedWithVersions(personId) {
      const found = new Map<string, DeletionVersion[]>();
      for (const version of sortedVersions(personId)) {
        if (
          version.reason !== "deletion" ||
          version.restoredAs !== null ||
          !isCanvasDeleted(personId, version.canvasId)
        ) {
          continue;
        }
        const entry = deletionVersion(version);
        if (entry.listed) {
          const versions = found.get(version.canvasId) ?? [];
          versions.push(entry);
          found.set(version.canvasId, versions);
        }
      }
      return [...found]
        .sort(([a], [b]) => compareText(a, b))
        .map(([canvasId, versions]) => ({ canvasId, versions }));
    },
    deletionVersions: (personId, canvasId) =>
      sortedVersions(personId)
        .filter(
          (version) =>
            version.canvasId === canvasId && version.reason === "deletion"
        )
        .map(deletionVersion),
    versionDocs: (personId, versionId) =>
      rowsOf(personId, versionId).map(copyRow),
    setRestoredAs(personId, versionIds, canvasId, name) {
      const versions = versionsOf(personId);
      for (const versionId of versionIds) {
        const version = versions.get(versionId);
        if (version !== undefined) {
          versions.set(versionId, {
            ...version,
            restoredAs: canvasId,
            restoredName: name,
          });
        }
      }
    },
    pruneVersions(personId, now) {
      const keptByCanvas = new Map<string, number>();
      const gone: string[] = [];
      for (const version of sortedVersions(personId)) {
        const live = !isCanvasDeleted(personId, version.canvasId);
        const newer = keptByCanvas.get(version.canvasId) ?? 0;
        keptByCanvas.set(version.canvasId, newer + 1);
        if (live && newer < SYNC_VERSIONS_KEEP_NEWEST) {
          continue;
        }
        if (version.createdAt < now - SYNC_VERSIONS_KEEP_MS) {
          gone.push(version.versionId);
        }
      }
      return deleteVersions(personId, gone);
    },
    versionReferences(personId, after, limit) {
      const rows = [...(state.versionDocs.get(personId)?.values() ?? [])]
        .filter((row) => after === null || isAfter(row, after))
        .sort(
          (a, b) =>
            a.savedAt - b.savedAt ||
            compareText(a.versionId, b.versionId) ||
            compareText(a.docId, b.docId)
        );
      return {
        rows: rows.slice(0, limit).map((row) => ({
          savedAt: row.savedAt,
          versionId: row.versionId,
          docId: row.docId,
          references: [...row.references],
        })),
        more: rows.length > limit,
      };
    },
    versionCanvasStates(personId, canvasId) {
      const docId = canvasDocId(canvasId);
      return sortedVersions(personId)
        .reverse()
        .filter((version) => version.canvasId === canvasId)
        .flatMap((version) => {
          const row = state.versionDocs
            .get(personId)
            ?.get(docKey(version.versionId, docId));
          return [row?.before ?? null, row?.copy ?? null].filter(
            (side): side is Uint8Array => side !== null
          );
        });
    },
    versionCanvasIds(personId) {
      return [
        ...new Set(sortedVersions(personId).map((version) => version.canvasId)),
      ].sort();
    },
  };
}
