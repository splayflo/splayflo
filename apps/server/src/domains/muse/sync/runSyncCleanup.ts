import {
  CANVAS_NODES,
  canvasDocId,
  collectPageIds,
  docJson,
  LIST_CANVASES,
  LIST_DOC_ID,
  loadDoc,
  parseDocId,
  SYNC_CLEANUP_AFTER_MS,
  SYNC_CLEANUP_BATCH,
  type VersionRowCursor,
} from "@splayflo/sync";
import { and, asc, eq, gt, isNotNull, isNull, lte } from "drizzle-orm";
import {
  generationAssets,
  syncCleanup,
  syncDocs,
  syncPeople,
} from "@/core/db/schema";
import { logEvent } from "@/core/logEvent";
import { createAgentUndoRetention } from "@/domains/muse/agentAccess/createAgentUndoRetention";
import { listPersonPages } from "@/domains/muse/pages/listPersonPages";
import { removePage } from "@/domains/muse/pages/removePage";
import { isRecord } from "@/types/typeguards";
import { getErrorMessage } from "@/utils/getErrorMessage";
import { SYNC_CLEANUP_VERSION_REREAD_MS } from "./constants";
import type {
  SyncCleanupCounts,
  SyncCleanupDeps,
  SyncCleanupResult,
} from "./types";

const MEDIA = "media:";
const DOC = "doc:";
const PAGE = "page:";

/** One person's pass: their counts, and whether a release rejected. */
type PersonPass = { counts: SyncCleanupCounts; releaseFailed: boolean };

/** What a person's pass pruned, filled right after pruning: their failed line carries it. */
type Pruned = { prunedVersions: number };

/** The keys of one root map of a document `core.read` answered; none for null. */
function keysOf(json: unknown, root: string): Set<string> {
  const map = isRecord(json) ? json[root] : undefined;
  return new Set(isRecord(map) ? Object.keys(map) : []);
}

/**
 * One pass of one person, or null when `stopped()` ended it before their
 * rows were written and no version was pruned. A stop after the pruning
 * deleted a version, or after the rows, ends the person with their line and
 * the counts so far, so nothing it deleted goes uncounted. Everything it
 * judges across a yield (a file unreferenced, a document unused) is judged
 * again, synchronously, right before it acts on it.
 */
async function cleanPerson(
  deps: SyncCleanupDeps,
  personId: string,
  /** Waits before every batch but the pass's first; false: stopped. */
  nextBatch: () => Promise<boolean>,
  pruned: Pruned
): Promise<PersonPass | null> {
  const started = performance.now();
  const now = deps.now();
  const dueBy = now - SYNC_CLEANUP_AFTER_MS;
  const { db, core, store } = deps;

  // 0. Versions past keeping go first: the references below are the kept ones'.
  const prunedVersions = store.pruneVersions(personId, now);
  pruned.prunedVersions = prunedVersions;

  /** Logs the person's line and answers their counts. */
  const finish = (
    counts: Omit<
      SyncCleanupCounts,
      "personId" | "prunedVersions" | "durationMs"
    >,
    releaseFailed: boolean
  ): PersonPass => {
    const line = {
      prunedVersions,
      ...counts,
      durationMs: Math.round(performance.now() - started),
    };
    logEvent("INFO", `sync cleanup ${personId}`, line);
    return { counts: { personId, ...line }, releaseFailed };
  };
  /** A stop before the person's rows: their line only when versions were pruned. */
  const endedEarly = (): PersonPass | null =>
    prunedVersions > 0
      ? finish(
          {
            unusedFiles: 0,
            deletedFiles: 0,
            unusedPages: 0,
            removedPages: 0,
            unusedDocs: 0,
            removedHistories: 0,
            relistedCanvases: 0,
            purgedDocs: 0,
          },
          false
        )
      : null;

  // 1. References: every live document, read in batches. Every document
  // changed after `seen` is read again before a file is judged (`refresh`).
  let seen =
    db
      .select({ headSeq: syncPeople.headSeq })
      .from(syncPeople)
      .where(eq(syncPeople.personId, personId))
      .get()?.headSeq ?? 0;
  const live = db
    .select({ docId: syncDocs.docId })
    .from(syncDocs)
    .where(
      and(
        eq(syncDocs.personId, personId),
        isNull(syncDocs.deletedAt),
        isNull(syncDocs.removedAt)
      )
    )
    .orderBy(asc(syncDocs.docId))
    .all()
    .map((row) => row.docId);
  const undo = createAgentUndoRetention(db, personId, store.storeId(), now);
  const references = new Set<string>();
  /** Every page id a live document holds. */
  const pagesHeld = new Set<string>();
  /** Each live canvas's node ids, by canvas id. */
  const nodes = new Map<string, Set<string>>();
  let listed = new Set<string>();
  const readable: string[] = [];
  for (let start = 0; start < live.length; start += SYNC_CLEANUP_BATCH) {
    if (!(await nextBatch())) {
      return endedEarly();
    }
    for (const docId of live.slice(start, start + SYNC_CLEANUP_BATCH)) {
      const read = core.read(personId, docId);
      const parsed = parseDocId(docId);
      if (read === null || parsed === null) {
        continue;
      }
      readable.push(docId);
      for (const reference of read.references) {
        references.add(reference);
      }
      for (const pageId of collectPageIds(read.json)) {
        pagesHeld.add(pageId);
      }
      if (parsed.kind === "canvas") {
        nodes.set(parsed.canvasId, keysOf(read.json, CANVAS_NODES));
      } else if (parsed.kind === "list") {
        listed = keysOf(read.json, LIST_CANVASES);
      }
    }
  }

  // And every kept version's document rows, in pages: the first in the same
  // synchronous turn as the last document batch, a wait before each after it.
  /** The largest `savedAt` of the version rows read; null while none was. */
  let latestSavedAt: number | null = null;
  /** Reads one page of version rows after `after`, adding their references. */
  const readVersionPage = (
    after: VersionRowCursor | null
  ): { last: VersionRowCursor | null; more: boolean } => {
    const page = store.versionReferences(personId, after, SYNC_CLEANUP_BATCH);
    for (const row of page.rows) {
      latestSavedAt = Math.max(latestSavedAt ?? row.savedAt, row.savedAt);
      for (const reference of row.references) {
        references.add(reference);
      }
    }
    const last = page.rows.at(-1);
    return {
      last:
        last === undefined
          ? after
          : {
              savedAt: last.savedAt,
              versionId: last.versionId,
              docId: last.docId,
            },
      more: page.more,
    };
  };
  let page = readVersionPage(null);
  while (page.more) {
    if (!(await nextBatch())) {
      return endedEarly();
    }
    page = readVersionPage(page.last);
  }

  // And the person's published pages, whose files count as referenced.
  /** The ids of the person's pages, as last read. */
  let pages = new Set<string>();
  /** Reads the person's pages again, adding their files' hashes. */
  const readPages = (): void => {
    pages = new Set();
    for (const row of listPersonPages(db, personId)) {
      pages.add(row.id);
      references.add(row.pictureHash);
      references.add(row.depthHash);
    }
  };
  readPages();

  /**
   * Reads every document changed since the last look, adding its references
   * and the pages it holds; every version row saved from a minute before the
   * latest one read, adding their references; and the person's pages, adding
   * their files. Synchronous.
   */
  function refresh(): void {
    const changed = db
      .select({ docId: syncDocs.docId, lastSeq: syncDocs.lastSeq })
      .from(syncDocs)
      .where(and(eq(syncDocs.personId, personId), gt(syncDocs.lastSeq, seen)))
      .all();
    // Each reversible graph mutation commits its activity and canvas update together.
    for (const { docId, lastSeq } of changed) {
      const parsed = parseDocId(docId);
      if (parsed?.kind === "canvas") {
        undo.refresh(parsed.canvasId);
      }
      seen = Math.max(seen, lastSeq);
      const read = core.read(personId, docId);
      for (const reference of read?.references ?? []) {
        references.add(reference);
      }
      for (const pageId of collectPageIds(read?.json)) {
        pagesHeld.add(pageId);
      }
    }
    let versions = readVersionPage(
      latestSavedAt === null
        ? null
        : {
            savedAt: latestSavedAt - SYNC_CLEANUP_VERSION_REREAD_MS,
            versionId: "",
            docId: "",
          }
    );
    while (versions.more) {
      versions = readVersionPage(versions.last);
    }
    readPages();
  }

  /** The canvases whose unreadable version state this pass has logged. */
  const unreadable = new Set<string>();
  /** What a canvas's kept versions hold; null: a state is unreadable. */
  type VersionsHold = { nodeIds: Set<string>; pageIds: Set<string> } | null;
  /**
   * Answers whether a kept version's canvas state holds a node of that
   * canvas, and whether a kept version of any of the person's canvases holds
   * a page (a restore as new copies a node under a new canvas id), reading
   * each canvas's states once per judge: make one per synchronous judgment.
   * A state that cannot be loaded holds every node of its canvas and every
   * page.
   */
  const versionJudge = (): {
    node: (canvasId: string, nodeId: string) => boolean;
    page: (pageId: string) => boolean;
  } => {
    /** The canvases the person has versions of, read once per judge. */
    let versionCanvases: string[] | undefined;
    const canvasesWithVersions = (): string[] => {
      if (versionCanvases === undefined) {
        versionCanvases = store.versionCanvasIds(personId);
      }
      return versionCanvases;
    };
    const holdOf = new Map<string, VersionsHold>();
    const read = (canvasId: string): VersionsHold => {
      const nodeIds = new Set<string>();
      const pageIds = new Set<string>();
      for (const state of store.versionCanvasStates(personId, canvasId)) {
        try {
          const doc = loadDoc("canvas", [state]);
          for (const nodeId of doc.getMap(CANVAS_NODES).keys()) {
            nodeIds.add(nodeId);
          }
          for (const pageId of collectPageIds(docJson(doc))) {
            pageIds.add(pageId);
          }
        } catch {
          if (!unreadable.has(canvasId)) {
            unreadable.add(canvasId);
            logEvent("WARNING", `sync cleanup version unreadable ${personId}`, {
              canvasId,
            });
          }
          return null;
        }
      }
      return { nodeIds, pageIds };
    };
    const holdFor = (canvasId: string): VersionsHold | undefined => {
      if (!holdOf.has(canvasId)) {
        holdOf.set(canvasId, read(canvasId));
      }
      return holdOf.get(canvasId);
    };
    return {
      node: (canvasId, nodeId) => {
        const hold = holdFor(canvasId);
        return (
          undo.nodes.get(canvasId)?.has(nodeId) === true ||
          hold === null ||
          hold?.nodeIds.has(nodeId) === true
        );
      },
      page: (pageId) => {
        return canvasesWithVersions().some((canvasId) => {
          const hold = holdFor(canvasId);
          return hold === null || hold?.pageIds.has(pageId) === true;
        });
      },
    };
  };

  /** A page no live document and no kept version of the person holds. */
  const pageUnused = (
    pageId: string,
    judge: ReturnType<typeof versionJudge>
  ): boolean =>
    !(pagesHeld.has(pageId) || undo.pages.has(pageId) || judge.page(pageId));

  // 2. Files the person holds that no reference names.
  const held = await deps.media.heldBy(personId);
  refresh();
  const pins = new Set(
    db
      .selectDistinct({ hash: generationAssets.hash })
      .from(generationAssets)
      .where(eq(generationAssets.personId, personId))
      .all()
      .map(({ hash }) => hash)
  );
  const unusedFiles = held.filter(
    (hash) => !(references.has(hash) || undo.media.has(hash) || pins.has(hash))
  );

  // 3. Documents: a history whose node its canvas lacks (a canvas the server
  // never stored holds none) and no kept version's canvas holds, a canvas
  // the list lacks.
  const heldByVersion = versionJudge();
  const unusedDocs = readable.filter((docId) => {
    const parsed = parseDocId(docId);
    if (parsed === null || parsed.kind === "list") {
      return false;
    }
    if (parsed.kind === "canvas") {
      return !listed.has(parsed.canvasId);
    }
    return !(
      nodes.get(parsed.canvasId)?.has(parsed.nodeId) ||
      heldByVersion.node(parsed.canvasId, parsed.nodeId)
    );
  });
  // Pages: one no live document and no kept version of the person holds.
  const unusedPages = [...pages].filter((id) => pageUnused(id, heldByVersion));

  // 4. One transaction: a row for each subject unused now, kept from the
  // pass that first found it; every other row of the person goes.
  const unused = new Set([
    ...unusedFiles.map((hash) => `${MEDIA}${hash}`),
    ...unusedPages.map((id) => `${PAGE}${id}`),
    ...unusedDocs.map((docId) => `${DOC}${docId}`),
  ]);
  const due = db.transaction(
    (tx) => {
      const rows = tx
        .select()
        .from(syncCleanup)
        .where(eq(syncCleanup.personId, personId))
        .all();
      const since = new Map<string, number>();
      for (const row of rows) {
        if (unused.has(row.subject)) {
          since.set(row.subject, row.unusedSince);
        } else {
          tx.delete(syncCleanup)
            .where(
              and(
                eq(syncCleanup.personId, personId),
                eq(syncCleanup.subject, row.subject)
              )
            )
            .run();
        }
      }
      for (const subject of unused) {
        if (!since.has(subject)) {
          tx.insert(syncCleanup)
            .values({ personId, subject, unusedSince: now })
            .run();
          since.set(subject, now);
        }
      }
      return [...since]
        .filter(([, unusedSince]) => unusedSince <= dueBy)
        .map(([subject]) => subject)
        .sort();
    },
    { behavior: "immediate" }
  );

  const done = (subject: string): void => {
    db.delete(syncCleanup)
      .where(
        and(
          eq(syncCleanup.personId, personId),
          eq(syncCleanup.subject, subject)
        )
      )
      .run();
  };

  // 5. Act on what has been unused for 7 days. The files first, in batches
  // with a yield before each after the first (a release that only drops the
  // person's row awaits nothing), each judged again right before its
  // release. A stop from here on still logs the person's line (`halted`).
  let halted = false;
  let releaseFailed = false;
  let deletedFiles = 0;
  const dueFiles = due.filter((subject) => subject.startsWith(MEDIA));
  for (
    let start = 0;
    !releaseFailed && start < dueFiles.length;
    start += SYNC_CLEANUP_BATCH
  ) {
    if (start > 0 && !(await nextBatch())) {
      halted = true;
      break;
    }
    for (const subject of dueFiles.slice(start, start + SYNC_CLEANUP_BATCH)) {
      const hash = subject.slice(MEDIA.length);
      refresh();
      if (!(references.has(hash) || undo.media.has(hash))) {
        try {
          const released = await deps.media.release(
            personId,
            [hash],
            (lockedHash) => {
              refresh();
              return !(
                references.has(lockedHash) || undo.media.has(lockedHash)
              );
            }
          );
          deletedFiles += released.deleted;
        } catch (error) {
          // The hashes not yet let go keep their rows: the next pass tries again.
          logEvent("ERROR", `sync cleanup failed ${personId}`, {
            error: getErrorMessage(error),
          });
          releaseFailed = true;
          break;
        }
      }
      done(subject);
    }
  }

  // The pages, in batches with a yield before each, each judged again after
  // it, synchronously, right before its removal (`refresh` reads the pages
  // and every document changed since). Its files fall to the usual rule
  // from the next pass.
  let removedPages = 0;
  const duePages = due.filter((subject) => subject.startsWith(PAGE));
  for (
    let start = 0;
    !halted && start < duePages.length;
    start += SYNC_CLEANUP_BATCH
  ) {
    if (!(await nextBatch())) {
      halted = true;
      break;
    }
    refresh();
    const heldByVersionNow = versionJudge();
    for (const subject of duePages.slice(start, start + SYNC_CLEANUP_BATCH)) {
      const id = subject.slice(PAGE.length);
      if (pages.has(id) && pageUnused(id, heldByVersionNow)) {
        removePage(db, personId, id);
        removedPages += 1;
      }
      done(subject);
    }
  }

  const histories: { subject: string; canvasId: string; nodeId: string }[] = [];
  const relist: string[] = [];
  for (const subject of due) {
    const parsed = subject.startsWith(DOC)
      ? parseDocId(subject.slice(DOC.length))
      : null;
    if (parsed === null || parsed.kind === "list") {
      continue;
    }
    if (parsed.kind === "canvas") {
      relist.push(parsed.canvasId);
    } else {
      histories.push({ subject, ...parsed });
    }
  }

  // The histories and the canvases in batches, with a yield before each;
  // each judged again after it, synchronously, right before its write.
  let removedHistories = 0;
  for (
    let start = 0;
    !halted && start < histories.length;
    start += SYNC_CLEANUP_BATCH
  ) {
    if (!(await nextBatch())) {
      halted = true;
      break;
    }
    refresh();
    const heldByVersionNow = versionJudge();
    for (const { subject, canvasId, nodeId } of histories.slice(
      start,
      start + SYNC_CLEANUP_BATCH
    )) {
      const docId = subject.slice(DOC.length);
      // Judged again: still live, its node still missing, from the versions too.
      const orphan =
        core.read(personId, docId) !== null &&
        !keysOf(
          core.read(personId, canvasDocId(canvasId))?.json,
          CANVAS_NODES
        ).has(nodeId) &&
        !heldByVersionNow.node(canvasId, nodeId);
      if (orphan) {
        const events = core.remove(personId, docId);
        removedHistories += events.length;
        for (const event of events) {
          deps.announce(event);
        }
      }
      done(subject);
    }
  }

  const inList = (): Set<string> =>
    keysOf(core.read(personId, LIST_DOC_ID)?.json, LIST_CANVASES);
  let relistedCanvases = 0;
  for (
    let start = 0;
    !halted && start < relist.length;
    start += SYNC_CLEANUP_BATCH
  ) {
    if (!(await nextBatch())) {
      halted = true;
      break;
    }
    const batch = relist.slice(start, start + SYNC_CLEANUP_BATCH);
    // Judged again: still live, still not in the list.
    const before = inList();
    const unlisted = batch.filter(
      (canvasId) =>
        !before.has(canvasId) &&
        core.read(personId, canvasDocId(canvasId)) !== null
    );
    if (unlisted.length > 0) {
      for (const event of core.relist(personId, unlisted)) {
        deps.announce(event);
      }
      const after = inList();
      relistedCanvases += unlisted.filter((id) => after.has(id)).length;
    }
    for (const canvasId of batch) {
      done(`${DOC}${canvasDocId(canvasId)}`);
    }
  }

  // 6. Purge every document deleted 7 days ago, canvases and histories alike.
  const purgeable = halted
    ? []
    : db
        .select({ docId: syncDocs.docId })
        .from(syncDocs)
        .where(
          and(
            eq(syncDocs.personId, personId),
            isNotNull(syncDocs.deletedAt),
            lte(syncDocs.deletedAt, dueBy),
            isNull(syncDocs.purgedAt)
          )
        )
        .all()
        .map((row) => row.docId);
  let purgedDocs = 0;
  for (let start = 0; start < purgeable.length; start += SYNC_CLEANUP_BATCH) {
    if (!(await nextBatch())) {
      break;
    }
    for (const docId of purgeable.slice(start, start + SYNC_CLEANUP_BATCH)) {
      core.purge(personId, docId);
      purgedDocs += 1;
    }
  }

  // 7. The person's line, also when a stop ended them after their rows.
  return finish(
    {
      unusedFiles: unusedFiles.length,
      deletedFiles,
      unusedPages: unusedPages.length,
      removedPages,
      unusedDocs: unusedDocs.length,
      removedHistories,
      relistedCanvases,
      purgedDocs,
    },
    releaseFailed
  );
}

/**
 * The server's cleanup (spec §11, step 4), for every person with a list:
 * versions past keeping are pruned first (versions spec §6); files no live
 * document or kept version of theirs references, histories whose node is
 * gone from its canvas and from every kept version of it, and live canvases
 * missing from the list are recorded in `sync_cleanup` when first found
 * unused; 7 days on the files are let go,
 * the histories removed and the canvases relisted as "Recovered canvas N".
 * Deleted documents are purged 7 days after `deletedAt`. Documents are read
 * and written only through the core, in batches of `SYNC_CLEANUP_BATCH`
 * with a yield between batches; `stopped()` ends the pass between batches
 * and between people (a person it ends after their rows were written still
 * gets their line, with the counts so far). A person whose cleaning throws
 * is logged, with what its pruning deleted, and skipped. Answers what it
 * did for each person it reached, and who failed.
 */
export async function runSyncCleanup(
  deps: SyncCleanupDeps
): Promise<SyncCleanupResult> {
  const people: SyncCleanupCounts[] = [];
  const failed: string[] = [];
  let batches = 0;
  const nextBatch = async (): Promise<boolean> => {
    if (batches > 0) {
      await deps.yieldNow();
    }
    batches += 1;
    return !deps.stopped();
  };
  for (const personId of deps.store.people()) {
    if (deps.stopped()) {
      break;
    }
    let cleaned: PersonPass | null;
    const pruned: Pruned = { prunedVersions: 0 };
    try {
      cleaned = await cleanPerson(deps, personId, nextBatch, pruned);
    } catch (error) {
      // One person's failure (a row Yjs cannot decode, a store that throws)
      // must not stop the people after them, every day. A pruning before
      // the throw is counted on the line.
      logEvent("ERROR", `sync cleanup failed ${personId}`, {
        error: getErrorMessage(error),
        prunedVersions: pruned.prunedVersions,
      });
      failed.push(personId);
      continue;
    }
    if (cleaned === null) {
      break;
    }
    people.push(cleaned.counts);
    if (cleaned.releaseFailed) {
      failed.push(personId);
    }
  }
  return { people, failed };
}
