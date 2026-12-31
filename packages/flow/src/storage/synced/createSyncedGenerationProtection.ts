import {
  GENERATION_OUTBOX_CAPABILITY,
  GENERATION_PROTOCOL,
} from "@splayflo/wire";
import { promisifyRequest } from "idb-keyval";
import type { LockManagerLike } from "@/storage/types";
import {
  SYNC_META_STORE,
  SYNC_META_STORE_ID_KEY,
  SYNC_META_WORLD_KEY,
} from "./constants";
import {
  createProtectedGenerationOutbox,
  type ProtectedGenerationOutboxOptions,
} from "./createProtectedGenerationOutbox";
import { migrateGenerationOutbox } from "./migrateGenerationOutbox";
import { openProtectedGenerationDatabase } from "./openProtectedGenerationDatabase";
import { protectedGenerationLockName } from "./protectedGenerationLockName";
import {
  inProtectedGenerationTransaction,
  protectedGenerationStore,
} from "./protectedGenerationStores";
import { isGenerationStoreId } from "./readGenerationCommand";
import { reconcileLocalGenerationReservations } from "./reconcileLocalGenerationReservations";
import type {
  GenerationCommandSession,
  PersonDatabase,
  ProtectedGenerationOpen,
  SyncedTab,
} from "./types";

type ProtectionTab = Pick<
  SyncedTab,
  "database" | "channel" | "generationOutbox" | "personId"
>;

type Options<T extends ProtectionTab> = Pick<
  ProtectedGenerationOutboxOptions,
  "readLocalMedia" | "beforeEnqueueLock" | "beforeEnqueue"
> & {
  indexedDB: IDBFactory;
  localStorage: Storage;
  locks: LockManagerLike | null;
  mayOpen: (tab: T, scope: ProtectedGenerationOpen) => boolean;
  session: (
    tab: T
  ) => (GenerationCommandSession & { signal: AbortSignal }) | null;
  mayQueue: (tab: T, world: string) => boolean;
  mayRead: (tab: T, world: string) => boolean;
  onVersionChange: () => void;
  openDatabase?: typeof openProtectedGenerationDatabase;
};

/** Opens protected storage only after Muse supplies a compatible, caught-up open. */
export function createSyncedGenerationProtection<T extends ProtectionTab>(
  options: Options<T>
) {
  type Selected = {
    tab: T;
    database: PersonDatabase;
    outbox: ReturnType<typeof createProtectedGenerationOutbox>;
    grant: ProtectedGenerationOpen | null;
    lastVerifiedWorld: string | null;
  };
  let selected: Selected | null = null;
  let opening: Promise<Selected | null> | null = null;
  let discovery: {
    tab: T;
    scope: ProtectedGenerationOpen;
    complete: boolean;
  } | null = null;
  const openings = new Set<Promise<unknown>>();
  const pending = () => Promise.allSettled([...openings]);
  const release = () => {
    discovery = null;
    selected?.outbox.close();
    selected?.database.close();
    selected = null;
  };
  const eligible = (tab: T, scope: ProtectedGenerationOpen) =>
    options.locks !== null &&
    !scope.signal.aborted &&
    !scope.verification.aborted &&
    !tab.generationOutbox.signal.aborted &&
    tab.personId === scope.personId &&
    isGenerationStoreId(scope.storeId) &&
    scope.generation?.protocol === GENERATION_PROTOCOL &&
    scope.generation.mode === "server" &&
    scope.generation.minimumMutationProtocol === GENERATION_PROTOCOL &&
    scope.generation.minimumOutboxCapability === GENERATION_OUTBOX_CAPABILITY &&
    options.mayOpen(tab, scope);

  const mayGuard = (tab: T) => discovery?.tab !== tab || discovery.complete;
  const mayQueue = (tab: T, world: string) =>
    mayGuard(tab) && options.mayQueue(tab, world);

  const active = (tab: T, session: ReturnType<Options<T>["session"]>) => {
    const scope = selected?.grant;
    return selected?.tab === tab &&
      session !== null &&
      scope !== null &&
      scope !== undefined &&
      scope.verification === session.signal &&
      scope.personId === session.personId &&
      scope.world === session.world &&
      scope.storeId === session.storeId &&
      mayGuard(tab) &&
      eligible(tab, scope)
      ? scope
      : null;
  };

  const connect = (tab: T) => {
    if (selected !== null && selected.tab === tab) {
      return Promise.resolve(selected);
    }
    opening ??= (async () => {
      const openDatabase =
        options.openDatabase ?? openProtectedGenerationDatabase;
      const database = await openDatabase({
        indexedDB: options.indexedDB,
        localStorage: options.localStorage,
        personId: tab.personId,
        onVersionChange: () => {
          release();
          options.onVersionChange();
        },
      });
      // A fresh authenticated open may share a pending IndexedDB connection.
      // The opening epoch cannot grant authority over the shared connection.
      if (tab.generationOutbox.signal.aborted) {
        database.close();
        return null;
      }
      const get = () => (selected?.tab === tab ? selected : null);
      const queue = createProtectedGenerationOutbox({
        db: database.db,
        personId: tab.personId,
        tabChannel: tab.channel,
        locks: options.locks,
        readLocalMedia: options.readLocalMedia,
        beforeEnqueueLock: options.beforeEnqueueLock,
        beforeEnqueue: options.beforeEnqueue,
        currentSession: () => active(tab, options.session(tab)),
        canEnqueue: (world) => mayQueue(tab, world),
        canQueueStop: (world) =>
          get()?.lastVerifiedWorld === world && mayQueue(tab, world),
      });
      const readOwned = async <R>(
        world: string,
        empty: R,
        read: () => Promise<R>,
        mayRead = () => options.mayRead(tab, world) && mayGuard(tab)
      ): Promise<R> => {
        if (!mayRead()) {
          return empty;
        }
        const rows = await read();
        return mayRead() ? rows : empty;
      };
      const outbox = {
        ...queue,
        list: (world: string) => readOwned(world, [], () => queue.list(world)),
        receipt: (world: string, batchId: string, commandId?: string) =>
          readOwned(world, null, () =>
            queue.receipt(world, batchId, commandId)
          ),
        listDiagnostics: (world: string) =>
          readOwned(
            world,
            { commands: [], stages: [] },
            () => queue.listDiagnostics(world),
            () => options.mayRead(tab, world)
          ),
      };
      selected = {
        tab,
        database,
        outbox,
        grant: null,
        lastVerifiedWorld: null,
      };
      return selected;
    })().finally(() => {
      opening = null;
    });
    return opening;
  };

  const matchesAddress = async (tab: T, scope: ProtectedGenerationOpen) => {
    const tx = tab.database.db.transaction(SYNC_META_STORE);
    const meta = tx.objectStore(SYNC_META_STORE);
    const [world, storeId] = await Promise.all([
      promisifyRequest<unknown>(meta.get(SYNC_META_WORLD_KEY)),
      promisifyRequest<unknown>(meta.get(SYNC_META_STORE_ID_KEY)),
    ]);
    return world === scope.world && storeId === scope.storeId;
  };

  const enable = async (tab: T, scope: ProtectedGenerationOpen) => {
    const locks = options.locks;
    if (locks === null || !eligible(tab, scope)) {
      return null;
    }
    const opened = { tab, scope, complete: false };
    discovery = opened;
    const current = () => discovery === opened && eligible(tab, scope);
    if (!((await matchesAddress(tab, scope)) && current())) {
      return null;
    }
    const connection = await connect(tab);
    if (connection === null || !current()) {
      return null;
    }
    connection.grant = null;
    const migrate = await migrateGenerationOutbox({
      source: tab.database.db,
      protectedDb: connection.database.db,
      personId: tab.personId,
      canMigrate: (candidate) => candidate === scope.world && current(),
      readLocalInput: options.readLocalMedia,
      locks,
      signal: scope.signal,
    });
    if (
      (migrate.status !== "readable" && migrate.status !== "absent") ||
      !current()
    ) {
      return null;
    }
    const reconciled = await locks.request(
      protectedGenerationLockName(tab.personId),
      { signal: scope.signal },
      async (lock) => {
        if (lock === null || !current()) {
          return false;
        }
        await reconcileLocalGenerationReservations({
          syncDb: tab.database.db,
          protectedDb: connection.database.db,
          locks,
          personId: tab.personId,
          world: scope.world,
        });
        if (!((await matchesAddress(tab, scope)) && current())) {
          return false;
        }
        await inProtectedGenerationTransaction(
          connection.database.db,
          ["worldState"],
          async (tx) => {
            const state = protectedGenerationStore(tx, "worldState", scope);
            const previous = await state.get([scope.world]);
            if (current() && previous?.serverMode !== GENERATION_PROTOCOL) {
              await state.put({
                ...previous,
                personId: scope.personId,
                world: scope.world,
                serverMode: GENERATION_PROTOCOL,
              });
            }
          }
        );
        return current();
      }
    );
    if (!(reconciled && current())) {
      return null;
    }
    connection.grant = scope;
    connection.lastVerifiedWorld = scope.world;
    opened.complete = true;
    return connection.outbox;
  };

  return {
    open: (tab: T, scope: ProtectedGenerationOpen) => {
      const work = enable(tab, scope);
      openings.add(work);
      const done = () => openings.delete(work);
      work.then(done, done);
      return work;
    },
    local: (tab: T) => {
      const world = selected?.lastVerifiedWorld;
      return selected?.tab === tab && world && mayQueue(tab, world)
        ? selected.outbox
        : null;
    },
    sender: (tab: T, request: ReturnType<Options<T>["session"]>) => {
      const scope = active(tab, request);
      return selected !== null && scope !== null
        ? { outbox: selected.outbox, signal: scope.signal }
        : null;
    },
    mayGuard,
    idle: async () => {
      const results = await pending();
      const commands = await selected?.outbox.idle();
      return {
        failed:
          results.some(({ status }) => status === "rejected") ||
          commands?.failed === true,
      };
    },
    close: release,
  };
}
