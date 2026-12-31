import { LIST_DOC_ID } from "@splayflo/sync";
import { promisifyRequest } from "idb-keyval";
import type { CanvasListRead, LocalSyncedCopyOptions } from "@/storage/types";
import {
  SYNC_DELETED_STORE,
  SYNC_DOCS_STORE,
  SYNC_META_STORE,
  SYNC_OVERLAYS_STORE,
  SYNC_ROWS_STORE,
} from "./constants";
import { createTabLiveDocs } from "./createTabLiveDocs";
import { docRowsRange } from "./docRowsRange";
import { openSyncDatabaseToLook } from "./openSyncDatabaseToLook";
import { readCanvasList } from "./readCanvasList";
import { readSyncMeta } from "./readSyncMeta";
import { readSyncRegistry } from "./readSyncRegistry";
import { syncDatabaseName } from "./syncDatabaseName";
import type { EditingLock, PersonDatabase, TabLiveDocs } from "./types";

type CopyScope = Pick<LocalSyncedCopyOptions, "world" | "storeId">;

type LocalSyncedTab = {
  database: PersonDatabase;
  live: TabLiveDocs;
  list: CanvasListRead;
  scope: CopyScope;
  checkScope: (tx: IDBTransaction) => Promise<void>;
  close: () => void;
};

/** Inspect one existing sync copy under a real account hold, without running recovery. */
export async function startLocalSyncedTab({
  personId,
  scope,
  indexedDB,
  localStorage,
  signal,
  editing,
  recheck,
  onConnectionLost,
}: {
  personId: string;
  scope?: CopyScope;
  indexedDB: IDBFactory;
  localStorage: Storage;
  signal: AbortSignal;
  editing: EditingLock;
  recheck?: () => Promise<boolean>;
  onConnectionLost: () => void;
}): Promise<LocalSyncedTab> {
  const release = await editing.holdStrict(personId, signal);
  let database: PersonDatabase | null = null;
  let live: TabLiveDocs | null = null;
  const close = (): void => {
    signal.removeEventListener("abort", close);
    database?.close();
    release();
    for (const id of live?.openIds() ?? []) {
      live?.close(id);
    }
  };
  signal.addEventListener("abort", close, { once: true });

  const assertAccount = (): void => {
    signal.throwIfAborted();
    const entry = readSyncRegistry(localStorage).get(personId);
    if (
      entry?.hasDatabase !== true ||
      entry.forgetting ||
      entry.signingOut !== null
    ) {
      throw new Error("This account's saved copy is unavailable");
    }
  };
  const checkAdmission = async (): Promise<void> => {
    assertAccount();
    if (recheck !== undefined && !(await recheck())) {
      throw new Error("The saved-copy admission changed");
    }
    assertAccount();
  };

  try {
    await checkAdmission();
    database = await openSyncDatabaseToLook(
      indexedDB,
      syncDatabaseName(personId),
      {
        signal,
        onConnectionLost: () => {
          close();
          onConnectionLost();
        },
      }
    );
    signal.throwIfAborted();
    if (database === null) {
      throw new Error("The saved sync database is missing");
    }
    const { db } = database;
    // An existing version number alone says nothing about the saved schema.
    const tx = db.transaction([
      SYNC_META_STORE,
      SYNC_ROWS_STORE,
      SYNC_DOCS_STORE,
      SYNC_OVERLAYS_STORE,
      SYNC_DELETED_STORE,
    ]);
    const [meta, listRows] = await Promise.all([
      readSyncMeta(tx),
      promisifyRequest(
        tx.objectStore(SYNC_ROWS_STORE).count(docRowsRange(LIST_DOC_ID))
      ),
    ]);
    const { world, storeId } = meta;
    if (
      world === null ||
      storeId === null ||
      (scope !== undefined &&
        (world !== scope.world || storeId !== scope.storeId))
    ) {
      throw new Error("The saved sync database has a different identity");
    }

    const checkScope = async (transaction: IDBTransaction): Promise<void> => {
      try {
        assertAccount();
        const current = await readSyncMeta(transaction);
        assertAccount();
        if (current.world !== world || current.storeId !== storeId) {
          throw new Error("The saved sync database identity changed");
        }
      } catch (error) {
        close();
        onConnectionLost();
        throw error;
      }
    };
    live = createTabLiveDocs({
      db,
      checkRead: checkScope,
      isOwner: () => false,
    });
    let list: CanvasListRead;
    try {
      list =
        meta.listKnown || listRows > 0
          ? {
              kind: "present",
              value: readCanvasList(await live.open(LIST_DOC_ID), {
                strict: true,
              }),
            }
          : { kind: "unknown" };
    } catch (error) {
      signal.throwIfAborted();
      list = { kind: "unreadable", reason: String(error) };
    }
    await checkAdmission();
    await checkScope(db.transaction(SYNC_META_STORE));
    assertAccount();
    return {
      database,
      live,
      list,
      scope: { world, storeId },
      checkScope,
      close,
    };
  } catch (error) {
    close();
    throw error;
  }
}
