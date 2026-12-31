import type { Database } from "bun:sqlite";
import {
  type ChangedDoc,
  canvasDocId,
  type DeletionVersion,
  type DocStatus,
  docMediaReferences,
  isListedDeletionVersion,
  loadDoc,
  parseDocId,
  SYNC_VERSIONS_KEEP_MS,
  SYNC_VERSIONS_KEEP_NEWEST,
  type SyncCoreStore,
  type VersionDocRow,
  type VersionDocSides,
  type VersionRow,
} from "@splayflo/sync";
import {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  inArray,
  isNull,
  lte,
  notInArray,
  or,
  sql,
} from "drizzle-orm";
import {
  syncDocs,
  syncPeople,
  syncUpdates,
  syncVersionDocs,
  syncVersions,
} from "@/core/db/schema";
import type { AppDatabase } from "@/core/db/types";
import { mintSyncStoreId } from "./mintSyncStoreId";

/** A Buffer over the same bytes, as Drizzle's buffer blob wants; nothing is copied. */
function toBuffer(bytes: Uint8Array): Buffer {
  return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

/** A plain Uint8Array over a blob's bytes, as Yjs and the core take them. */
function toBytes(buffer: Buffer): Uint8Array {
  return new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
}

function toNullableBytes(buffer: Buffer | null): Uint8Array | null {
  return buffer === null ? null : toBytes(buffer);
}

function toNullableBuffer(bytes: Uint8Array | null): Buffer | null {
  return bytes === null ? null : toBuffer(bytes);
}

function isStringList(value: unknown): value is string[] {
  return (
    Array.isArray(value) && value.every((item) => typeof item === "string")
  );
}

/** A row's stored `references`, read; a value that is not a JSON list of strings throws, naming the row. */
function readReferences(row: {
  versionId: string;
  docId: string;
  references: string;
}): string[] {
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(row.references);
  } catch {
    // Read as unreadable below.
  }
  if (!isStringList(parsed)) {
    throw new Error(
      `sync store: the references of version ${row.versionId} document ${row.docId} cannot be read`
    );
  }
  return parsed;
}

function toDocRow(row: typeof syncVersionDocs.$inferSelect): VersionDocRow {
  return {
    ...row,
    before: toNullableBytes(row.before),
    copy: toNullableBytes(row.copy),
    beforeVector: toNullableBytes(row.beforeVector),
    copyVector: toNullableBytes(row.copyVector),
    references: readReferences(row),
  };
}

function statusOf(row: {
  deletedAt: number | null;
  removedAt: number | null;
}): DocStatus {
  if (row.deletedAt !== null) {
    return "deleted";
  }
  return row.removedAt === null ? "live" : "removed";
}

function kindOf(docId: string) {
  const parsed = parseDocId(docId);
  if (parsed === null) {
    throw new Error(`sync store: a malformed document id: ${docId}`);
  }
  return parsed.kind;
}

/**
 * The exchange core's store over SQLite (spec §4): synchronous, every query
 * here. `transaction` is bun:sqlite's immediate transaction; every call made
 * inside it joins it, and the multi-statement writes below run in one of
 * their own (a savepoint inside the core's), so each is whole on its own too.
 * The store id is minted at creation: build the store once the video store's
 * owner lock is held. `sqlite` is the connection under `db`: Drizzle's own
 * transaction cannot nest, bun:sqlite's turns a nested one into a savepoint.
 */
export function createSyncStore(deps: {
  db: AppDatabase;
  sqlite: Database;
  now: () => number;
}): SyncCoreStore {
  const { db } = deps;
  const storeId = mintSyncStoreId(db, deps.now);
  const inOne = <T>(fn: () => T, mode?: "read"): T => {
    const tx = deps.sqlite.transaction(fn);
    return mode === "read" ? tx.deferred() : tx.immediate();
  };
  const docRow = (personId: string, docId: string) =>
    and(eq(syncDocs.personId, personId), eq(syncDocs.docId, docId));
  const standing = (personId: string, docId: string) => {
    const row = db
      .select({ deletedAt: syncDocs.deletedAt, removedAt: syncDocs.removedAt })
      .from(syncDocs)
      .where(docRow(personId, docId))
      .get();
    return row === undefined ? null : statusOf(row);
  };
  const deleteRows = (personId: string, docId: string) =>
    db
      .delete(syncUpdates)
      .where(
        and(eq(syncUpdates.personId, personId), eq(syncUpdates.docId, docId))
      )
      .run();

  const nextSeq = (personId: string): number => {
    const row = db
      .insert(syncPeople)
      .values({ personId, headSeq: 1 })
      .onConflictDoUpdate({
        target: syncPeople.personId,
        set: { headSeq: sql`${syncPeople.headSeq} + 1` },
      })
      .returning({ headSeq: syncPeople.headSeq })
      .get();
    return row.headSeq;
  };

  const isDeleted = (personId: string, docId: string): boolean => {
    const row = db
      .select({ deletedAt: syncDocs.deletedAt })
      .from(syncDocs)
      .where(docRow(personId, docId))
      .get();
    return (row?.deletedAt ?? null) !== null;
  };
  /** Whether each canvas is marked deleted, read once per canvas. */
  const canvasDeleted = (personId: string) => {
    const known = new Map<string, boolean>();
    return (canvasId: string): boolean => {
      const deleted =
        known.get(canvasId) ?? isDeleted(personId, canvasDocId(canvasId));
      known.set(canvasId, deleted);
      return deleted;
    };
  };
  const versionKey = (personId: string, versionId: string) =>
    and(
      eq(syncVersions.personId, personId),
      eq(syncVersions.versionId, versionId)
    );
  const newestFirst = [
    desc(syncVersions.createdAt),
    desc(syncVersions.versionId),
  ];
  /** Deletes the versions and their document rows. */
  const deleteVersions = (personId: string, versionIds: readonly string[]) => {
    if (versionIds.length === 0) {
      return 0;
    }
    db.delete(syncVersionDocs)
      .where(
        and(
          eq(syncVersionDocs.personId, personId),
          inArray(syncVersionDocs.versionId, [...versionIds])
        )
      )
      .run();
    db.delete(syncVersions)
      .where(
        and(
          eq(syncVersions.personId, personId),
          inArray(syncVersions.versionId, [...versionIds])
        )
      )
      .run();
    return versionIds.length;
  };
  /** Each version's document rows without their blobs, by docId. */
  const sidesOf = (personId: string, versionIds: readonly string[]) => {
    const sides = new Map<
      string,
      (VersionDocSides & {
        beforeCards: number | null;
        copyCards: number | null;
      })[]
    >();
    if (versionIds.length === 0) {
      return sides;
    }
    const rows = db
      .select({
        versionId: syncVersionDocs.versionId,
        docId: syncVersionDocs.docId,
        beforeVector: syncVersionDocs.beforeVector,
        copyVector: syncVersionDocs.copyVector,
        copyDeleted: syncVersionDocs.copyDeleted,
        hasBefore: sql`${syncVersionDocs.before} is not null`.mapWith(Boolean),
        hasCopy: sql`${syncVersionDocs.copy} is not null`.mapWith(Boolean),
        beforeCards: syncVersionDocs.beforeCards,
        copyCards: syncVersionDocs.copyCards,
      })
      .from(syncVersionDocs)
      .where(
        and(
          eq(syncVersionDocs.personId, personId),
          inArray(syncVersionDocs.versionId, [...versionIds])
        )
      )
      .orderBy(asc(syncVersionDocs.docId))
      .all();
    for (const row of rows) {
      const list = sides.get(row.versionId) ?? [];
      list.push({
        ...row,
        beforeVector: toNullableBytes(row.beforeVector),
        copyVector: toNullableBytes(row.copyVector),
      });
      sides.set(row.versionId, list);
    }
    return sides;
  };
  /** The deletion versions as the drawer reads them, each with whether it is listed. */
  const deletionEntries = (
    personId: string,
    versions: readonly VersionRow[]
  ): DeletionVersion[] => {
    const sides = sidesOf(
      personId,
      versions.map((version) => version.versionId)
    );
    return versions.map((version) => ({
      versionId: version.versionId,
      deletedBy: version.deletedBy,
      device: version.device,
      canvasName: version.canvasName,
      restoredAs: version.restoredAs,
      restoredName: version.restoredName,
      createdAt: version.createdAt,
      listed: isListedDeletionVersion(
        version.deletedBy,
        sides.get(version.versionId) ?? [],
        canvasDocId(version.canvasId)
      ),
    }));
  };
  /** Canvas ids to the ids found for them, by canvas id, the ids in the order asked. */
  const byCanvas = (
    found: Map<string, Set<string>>,
    asked: readonly string[]
  ) =>
    [...found]
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([canvasId, ids]) => ({
        canvasId,
        reconnectIds: asked.filter(
          (id, index) => ids.has(id) && asked.indexOf(id) === index
        ),
      }));

  return {
    storeId: () => storeId,
    liveDocumentIds(personId, docIds) {
      const rows = db
        .select({ id: syncDocs.docId })
        .from(syncDocs)
        .where(
          and(
            eq(syncDocs.personId, personId),
            isNull(syncDocs.deletedAt),
            isNull(syncDocs.removedAt),
            sql`${syncDocs.docId} IN (SELECT value FROM json_each(${JSON.stringify(docIds)}))`
          )
        )
        .all();
      return new Set(rows.map(({ id }) => id));
    },
    load(personId, docId) {
      const row = db
        .select({
          state: syncDocs.state,
          deletedAt: syncDocs.deletedAt,
          removedAt: syncDocs.removedAt,
        })
        .from(syncDocs)
        .where(docRow(personId, docId))
        .get();
      if (row === undefined) {
        return null;
      }
      const updates = db
        .select({ update: syncUpdates.update })
        .from(syncUpdates)
        .where(
          and(eq(syncUpdates.personId, personId), eq(syncUpdates.docId, docId))
        )
        .orderBy(asc(syncUpdates.seq))
        .all();
      return {
        state: row.state === null ? null : toBytes(row.state),
        updates: updates.map((stored) => toBytes(stored.update)),
        status: statusOf(row),
      };
    },
    isDeleted,
    isInTransaction: () => deps.sqlite.inTransaction,
    transaction: inOne,
    append: (personId, docId, update) =>
      inOne(() => {
        const now = deps.now();
        const seq = nextSeq(personId);
        db.insert(syncUpdates)
          .values({
            personId,
            seq,
            docId,
            update: toBuffer(update),
            createdAt: now,
          })
          .run();
        const row = db
          .insert(syncDocs)
          .values({
            personId,
            docId,
            kind: kindOf(docId),
            state: null,
            rowCount: 1,
            lastSeq: seq,
            createdAt: now,
            updatedAt: now,
          })
          .onConflictDoUpdate({
            target: [syncDocs.personId, syncDocs.docId],
            // A removed history starts afresh from this append.
            set: {
              rowCount: sql`${syncDocs.rowCount} + 1`,
              lastSeq: seq,
              updatedAt: now,
              removedAt: null,
            },
          })
          .returning({ rowCount: syncDocs.rowCount })
          .get();
        return { seq, rowCount: row.rowCount };
      }),
    fold: (personId, docId, state, throughSeq) =>
      inOne(() => {
        const rows = and(
          eq(syncUpdates.personId, personId),
          eq(syncUpdates.docId, docId)
        );
        db.delete(syncUpdates)
          .where(and(rows, lte(syncUpdates.seq, throughSeq)))
          .run();
        const left = db
          .select({ rows: count() })
          .from(syncUpdates)
          .where(rows)
          .get();
        db.update(syncDocs)
          .set({
            state: toBuffer(state),
            rowCount: left?.rows ?? 0,
            updatedAt: deps.now(),
          })
          .where(docRow(personId, docId))
          .run();
      }),
    markDeleted: (personId, docIds, name) =>
      inOne(() => {
        const marked: { docId: string; seq: number }[] = [];
        for (const docId of docIds) {
          const row = db
            .select({ deletedAt: syncDocs.deletedAt })
            .from(syncDocs)
            .where(docRow(personId, docId))
            .get();
          if (row !== undefined && row.deletedAt !== null) {
            continue;
          }
          const now = deps.now();
          const seq = nextSeq(personId);
          const kind = kindOf(docId);
          const deletedName = kind === "canvas" ? (name ?? null) : null;
          db.insert(syncDocs)
            .values({
              personId,
              docId,
              kind,
              state: null,
              rowCount: 0,
              lastSeq: seq,
              createdAt: now,
              updatedAt: now,
              deletedAt: now,
              deletedName,
            })
            .onConflictDoUpdate({
              target: [syncDocs.personId, syncDocs.docId],
              set: {
                lastSeq: seq,
                updatedAt: now,
                deletedAt: now,
                deletedName,
              },
            })
            .run();
          marked.push({ docId, seq });
        }
        return marked;
      }),
    deletedName(personId, canvasId) {
      const row = db
        .select({
          deletedAt: syncDocs.deletedAt,
          deletedName: syncDocs.deletedName,
        })
        .from(syncDocs)
        .where(docRow(personId, canvasDocId(canvasId)))
        .get();
      return row === undefined || row.deletedAt === null
        ? null
        : row.deletedName;
    },
    purge: (personId, docId) =>
      inOne(() => {
        if (standing(personId, docId) !== "deleted") {
          throw new Error(
            `sync store: purge of a document not deleted: ${docId}`
          );
        }
        const now = deps.now();
        deleteRows(personId, docId);
        db.update(syncDocs)
          .set({
            state: null,
            rowCount: 0,
            updatedAt: now,
            purgedAt: sql`coalesce(${syncDocs.purgedAt}, ${now})`,
          })
          .where(docRow(personId, docId))
          .run();
      }),
    remove: (personId, docId) =>
      inOne(() => {
        if (standing(personId, docId) !== "live") {
          throw new Error(
            `sync store: remove of a document not live: ${docId}`
          );
        }
        const now = deps.now();
        const seq = nextSeq(personId);
        deleteRows(personId, docId);
        db.update(syncDocs)
          .set({
            state: null,
            rowCount: 0,
            lastSeq: seq,
            updatedAt: now,
            removedAt: now,
          })
          .where(docRow(personId, docId))
          .run();
        return { seq };
      }),
    docIds: (personId, prefix) =>
      db
        .select({ docId: syncDocs.docId })
        .from(syncDocs)
        .where(
          and(
            eq(syncDocs.personId, personId),
            sql`substr(${syncDocs.docId}, 1, ${prefix.length}) = ${prefix}`
          )
        )
        .all()
        .map((row) => row.docId),
    people: () =>
      db
        .selectDistinct({ personId: syncDocs.personId })
        .from(syncDocs)
        .where(eq(syncDocs.docId, "list"))
        .all()
        .map((row) => row.personId)
        // Sorted as the memory store sorts, by UTF-16 code unit.
        .sort(),
    changesSince(personId, since, limit) {
      const head = db
        .select({ headSeq: syncPeople.headSeq })
        .from(syncPeople)
        .where(eq(syncPeople.personId, personId))
        .get();
      const rows = db
        .select({
          docId: syncDocs.docId,
          lastSeq: syncDocs.lastSeq,
          deletedAt: syncDocs.deletedAt,
          removedAt: syncDocs.removedAt,
        })
        .from(syncDocs)
        .where(
          and(eq(syncDocs.personId, personId), gt(syncDocs.lastSeq, since))
        )
        .orderBy(asc(syncDocs.lastSeq))
        .limit(limit + 1)
        .all();
      const docs: ChangedDoc[] = rows.slice(0, limit).map((row) => ({
        docId: row.docId,
        lastSeq: row.lastSeq,
        status: statusOf(row),
      }));
      return { headSeq: head?.headSeq ?? 0, docs, more: rows.length > limit };
    },
    version: (personId, versionId) =>
      db
        .select()
        .from(syncVersions)
        .where(versionKey(personId, versionId))
        .get() ?? null,
    findVersion: (personId, reconnectId, canvasId) =>
      db
        .select()
        .from(syncVersions)
        .where(
          and(
            eq(syncVersions.personId, personId),
            eq(syncVersions.reconnectId, reconnectId),
            eq(syncVersions.canvasId, canvasId),
            isNull(syncVersions.restoredAs)
          )
        )
        .orderBy(asc(syncVersions.createdAt), asc(syncVersions.versionId))
        .limit(1)
        .get() ?? null,
    mintVersion(version) {
      db.insert(syncVersions)
        .values({ ...version, bytes: 0 })
        .run();
    },
    setVersionReason(personId, versionId, reason, deletedBy) {
      db.update(syncVersions)
        .set({ reason, deletedBy })
        .where(versionKey(personId, versionId))
        .run();
    },
    versionDoc(personId, versionId, docId) {
      const row = db
        .select()
        .from(syncVersionDocs)
        .where(
          and(
            eq(syncVersionDocs.personId, personId),
            eq(syncVersionDocs.versionId, versionId),
            eq(syncVersionDocs.docId, docId)
          )
        )
        .get();
      return row === undefined ? null : toDocRow(row);
    },
    saveVersionDoc: (row) =>
      inOne(() => {
        // Foreign keys are off on this connection: check the version here.
        const version = db
          .select({ versionId: syncVersions.versionId })
          .from(syncVersions)
          .where(versionKey(row.personId, row.versionId))
          .get();
        if (version === undefined) {
          throw new Error(
            `sync store: a document row for a version the person does not have: ${row.versionId}`
          );
        }
        const values = {
          before: toNullableBuffer(row.before),
          copy: toNullableBuffer(row.copy),
          beforeVector: toNullableBuffer(row.beforeVector),
          copyVector: toNullableBuffer(row.copyVector),
          beforeCards: row.beforeCards,
          copyCards: row.copyCards,
          copyDeleted: row.copyDeleted,
          references: JSON.stringify(row.references),
          savedAt: row.savedAt,
        };
        db.insert(syncVersionDocs)
          .values({
            personId: row.personId,
            versionId: row.versionId,
            docId: row.docId,
            ...values,
          })
          .onConflictDoUpdate({
            target: [
              syncVersionDocs.personId,
              syncVersionDocs.versionId,
              syncVersionDocs.docId,
            ],
            set: values,
          })
          .run();
        const total = db
          .select({
            total: sql`coalesce(sum(coalesce(length(${syncVersionDocs.before}), 0) + coalesce(length(${syncVersionDocs.copy}), 0)), 0)`,
          })
          .from(syncVersionDocs)
          .where(
            and(
              eq(syncVersionDocs.personId, row.personId),
              eq(syncVersionDocs.versionId, row.versionId)
            )
          );
        db.update(syncVersions)
          .set({ bytes: sql`(${total})` })
          .where(versionKey(row.personId, row.versionId))
          .run();
      }),
    trimVersions: (personId, canvasId, keep, keepVersionIds) =>
      inOne(() => {
        const gone = db
          .select({ versionId: syncVersions.versionId })
          .from(syncVersions)
          .where(
            and(
              eq(syncVersions.personId, personId),
              eq(syncVersions.canvasId, canvasId)
            )
          )
          .orderBy(...newestFirst)
          .all()
          .slice(keep)
          .map((version) => version.versionId)
          .filter((versionId) => !keepVersionIds.has(versionId));
        return deleteVersions(personId, gone);
      }),
    trimPersonVersions: (personId, maxBytes, keepVersionIds) =>
      inOne(() => {
        const kept = [...keepVersionIds];
        let deleted = 0;
        for (;;) {
          const sum = db
            .select({
              total: sql<number>`coalesce(sum(${syncVersions.bytes}), 0)`,
            })
            .from(syncVersions)
            .where(eq(syncVersions.personId, personId))
            .get();
          if ((sum?.total ?? 0) <= maxBytes) {
            return deleted;
          }
          const oldest = db
            .select({ versionId: syncVersions.versionId })
            .from(syncVersions)
            .where(
              and(
                eq(syncVersions.personId, personId),
                notInArray(syncVersions.versionId, kept)
              )
            )
            .orderBy(asc(syncVersions.createdAt), asc(syncVersions.versionId))
            .limit(1)
            .get();
          if (oldest === undefined) {
            return deleted;
          }
          deleted += deleteVersions(personId, [oldest.versionId]);
        }
      }),
    versions(personId, canvasId) {
      const versions = db
        .select()
        .from(syncVersions)
        .where(
          and(
            eq(syncVersions.personId, personId),
            eq(syncVersions.canvasId, canvasId),
            inArray(syncVersions.reason, ["reconnect", "restore"])
          )
        )
        .orderBy(...newestFirst)
        .all();
      const sides = sidesOf(
        personId,
        versions.map((version) => version.versionId)
      );
      return versions.map((version) => ({
        versionId: version.versionId,
        reason: version.reason,
        device: version.device,
        createdAt: version.createdAt,
        restoredSide: version.restoredSide,
        restoredFromReason: version.restoredFromReason,
        restoredFromDevice: version.restoredFromDevice,
        docs: (sides.get(version.versionId) ?? []).map((row) => ({
          docId: row.docId,
          hasBefore: row.hasBefore,
          hasCopy: row.hasCopy,
          beforeCards: row.beforeCards,
          copyCards: row.copyCards,
        })),
      }));
    },
    reconnectVersions(personId, reconnectIds) {
      const versions = db
        .select()
        .from(syncVersions)
        .where(
          and(
            eq(syncVersions.personId, personId),
            inArray(syncVersions.reconnectId, [...reconnectIds])
          )
        )
        .orderBy(...newestFirst)
        .all();
      const deletedCanvas = canvasDeleted(personId);
      const live = versions.filter(
        (version) =>
          version.reason === "reconnect" && !deletedCanvas(version.canvasId)
      );
      const elsewhere = versions.filter(
        (version) =>
          version.reason === "deletion" &&
          version.deletedBy === "elsewhere" &&
          version.restoredAs === null &&
          deletedCanvas(version.canvasId)
      );
      const listed = deletionEntries(personId, elsewhere);
      const gather = (found: VersionRow[]) => {
        const canvases = new Map<string, Set<string>>();
        for (const { canvasId, reconnectId } of found) {
          if (reconnectId !== null) {
            const ids = canvases.get(canvasId) ?? new Set<string>();
            ids.add(reconnectId);
            canvases.set(canvasId, ids);
          }
        }
        return byCanvas(canvases, reconnectIds);
      };
      return {
        canvases: gather(live),
        deleted: gather(elsewhere.filter((_, index) => listed[index]?.listed)),
      };
    },
    deletedWithVersions(personId) {
      const deletedCanvas = canvasDeleted(personId);
      const versions = db
        .select()
        .from(syncVersions)
        .where(
          and(
            eq(syncVersions.personId, personId),
            eq(syncVersions.reason, "deletion"),
            isNull(syncVersions.restoredAs)
          )
        )
        .orderBy(...newestFirst)
        .all()
        .filter((version) => deletedCanvas(version.canvasId));
      const entries = deletionEntries(personId, versions);
      const found = new Map<string, DeletionVersion[]>();
      versions.forEach((version, index) => {
        const entry = entries[index];
        if (entry?.listed) {
          const list = found.get(version.canvasId) ?? [];
          list.push(entry);
          found.set(version.canvasId, list);
        }
      });
      return [...found]
        .sort(([a], [b]) => (a < b ? -1 : 1))
        .map(([canvasId, list]) => ({ canvasId, versions: list }));
    },
    deletionVersions: (personId, canvasId) =>
      deletionEntries(
        personId,
        db
          .select()
          .from(syncVersions)
          .where(
            and(
              eq(syncVersions.personId, personId),
              eq(syncVersions.canvasId, canvasId),
              eq(syncVersions.reason, "deletion")
            )
          )
          .orderBy(...newestFirst)
          .all()
      ),
    versionDocs: (personId, versionId) =>
      db
        .select()
        .from(syncVersionDocs)
        .where(
          and(
            eq(syncVersionDocs.personId, personId),
            eq(syncVersionDocs.versionId, versionId)
          )
        )
        .orderBy(asc(syncVersionDocs.docId))
        .all()
        .map(toDocRow),
    setRestoredAs(personId, versionIds, canvasId, name) {
      db.update(syncVersions)
        .set({ restoredAs: canvasId, restoredName: name })
        .where(
          and(
            eq(syncVersions.personId, personId),
            inArray(syncVersions.versionId, [...versionIds])
          )
        )
        .run();
    },
    pruneVersions: (personId, now) =>
      inOne(() => {
        const deletedCanvas = canvasDeleted(personId);
        const newerByCanvas = new Map<string, number>();
        const gone: string[] = [];
        const versions = db
          .select({
            versionId: syncVersions.versionId,
            canvasId: syncVersions.canvasId,
            createdAt: syncVersions.createdAt,
          })
          .from(syncVersions)
          .where(eq(syncVersions.personId, personId))
          .orderBy(...newestFirst)
          .all();
        for (const version of versions) {
          const newer = newerByCanvas.get(version.canvasId) ?? 0;
          newerByCanvas.set(version.canvasId, newer + 1);
          if (
            !deletedCanvas(version.canvasId) &&
            newer < SYNC_VERSIONS_KEEP_NEWEST
          ) {
            continue;
          }
          if (version.createdAt < now - SYNC_VERSIONS_KEEP_MS) {
            gone.push(version.versionId);
          }
        }
        return deleteVersions(personId, gone);
      }),
    versionReferences(personId, after, limit) {
      const llm = sql`${syncVersionDocs.docId} LIKE 'llm:%'`;
      const rows = db
        .select({
          savedAt: syncVersionDocs.savedAt,
          versionId: syncVersionDocs.versionId,
          docId: syncVersionDocs.docId,
          references: syncVersionDocs.references,
          before: sql<Buffer | null>`CASE WHEN ${llm} THEN ${syncVersionDocs.before} END`,
          copy: sql<Buffer | null>`CASE WHEN ${llm} THEN ${syncVersionDocs.copy} END`,
        })
        .from(syncVersionDocs)
        .where(
          and(
            eq(syncVersionDocs.personId, personId),
            after === null
              ? undefined
              : or(
                  gt(syncVersionDocs.savedAt, after.savedAt),
                  and(
                    eq(syncVersionDocs.savedAt, after.savedAt),
                    gt(syncVersionDocs.versionId, after.versionId)
                  ),
                  and(
                    eq(syncVersionDocs.savedAt, after.savedAt),
                    eq(syncVersionDocs.versionId, after.versionId),
                    gt(syncVersionDocs.docId, after.docId)
                  )
                )
          )
        )
        .orderBy(
          asc(syncVersionDocs.savedAt),
          asc(syncVersionDocs.versionId),
          asc(syncVersionDocs.docId)
        )
        .limit(limit + 1)
        .all();
      return {
        rows: rows.slice(0, limit).map(({ before, copy, ...row }) => {
          const references = new Set(readReferences(row));
          // Archived History can predate indexing of generation input hashes.
          for (const state of [before, copy]) {
            if (state === null) {
              continue;
            }
            const doc = loadDoc("llm", [toBytes(state)]);
            try {
              for (const hash of docMediaReferences(doc)) {
                references.add(hash);
              }
            } finally {
              doc.destroy();
            }
          }
          return { ...row, references: [...references] };
        }),
        more: rows.length > limit,
      };
    },
    versionCanvasStates: (personId, canvasId) =>
      db
        .select({ before: syncVersionDocs.before, copy: syncVersionDocs.copy })
        .from(syncVersionDocs)
        .innerJoin(
          syncVersions,
          and(
            eq(syncVersions.personId, syncVersionDocs.personId),
            eq(syncVersions.versionId, syncVersionDocs.versionId)
          )
        )
        .where(
          and(
            eq(syncVersions.personId, personId),
            eq(syncVersions.canvasId, canvasId),
            eq(syncVersionDocs.docId, canvasDocId(canvasId))
          )
        )
        .orderBy(asc(syncVersions.createdAt), asc(syncVersions.versionId))
        .all()
        .flatMap((row) =>
          [row.before, row.copy]
            .filter((side): side is Buffer => side !== null)
            .map(toBytes)
        ),
    versionCanvasIds: (personId) =>
      db
        .selectDistinct({ canvasId: syncVersions.canvasId })
        .from(syncVersions)
        .where(eq(syncVersions.personId, personId))
        .orderBy(asc(syncVersions.canvasId))
        .all()
        .map((row) => row.canvasId),
  };
}
