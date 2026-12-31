import { MEDIA_GC_LOCK, MEDIA_LOCK } from "@/storage/constants";
import { dropQueuedUploads } from "@/storage/local/media/dropQueuedUploads";
import type { LockManagerLike } from "@/storage/types";
import {
  EMPTY_SYNC_PERSON,
  SYNC_EDITING_LOCK_PREFIX,
  SYNC_PEOPLE_LOCK,
} from "./constants";
import {
  fingerprintSignOutDatabase,
  fingerprintSignOutLegacyDatabase,
  fingerprintSignOutRegistry,
  fingerprintSignOutUploads,
} from "./fingerprintSignOutState";
import { openProtectedGenerationDatabaseToLook } from "./openProtectedGenerationDatabaseToLook";
import {
  protectedGenerationDatabaseName,
  protectedGenerationDiscoveryKey,
} from "./protectedGenerationDatabaseName";
import { protectedGenerationLockName } from "./protectedGenerationLockName";
import {
  inProtectedGenerationTransaction,
  PROTECTED_GENERATION_PURGE_WORLD,
  PROTECTED_GENERATION_STORE_NAMES,
  PROTECTED_GENERATION_STORES,
  protectedGenerationStore,
} from "./protectedGenerationStores";
import type { ProtectedGenerationPurge } from "./protectedGenerationTypes";
import { syncDatabaseName } from "./syncDatabaseName";
import type { SyncedAccountDeps } from "./types";
import { updateSyncPerson } from "./updateSyncPerson";
import { withWebLockIfFree } from "./withWebLockIfFree";

const PURGE = PROTECTED_GENERATION_STORES.purge;
const PROTECTED_DATA = PROTECTED_GENERATION_STORE_NAMES.filter(
  (name) => name !== PURGE
);

function deleteDatabase(indexedDB: IDBFactory, name: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(name);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

function lock<T>(locks: LockManagerLike, name: string, work: () => Promise<T>) {
  return locks.request(name, { mode: "exclusive" }, (hold) => {
    if (hold === null) {
      throw new Error("Sign-out could not obtain the lock for local cleanup");
    }
    return work();
  });
}

async function purgeDecision(db: IDBDatabase, personId: string) {
  const tx = db.transaction(PURGE);
  const decisions = await protectedGenerationStore(tx, PURGE, {
    personId,
  }).getAll();
  if (decisions.length > 1) {
    throw new Error("Multiple protected sign-out decisions for this person");
  }
  return decisions[0] ?? null;
}

async function writePurgeDecision(
  db: IDBDatabase,
  decision: ProtectedGenerationPurge
) {
  await inProtectedGenerationTransaction(db, [PURGE], (tx) =>
    protectedGenerationStore(tx, PURGE, { personId: decision.personId }).put(
      decision
    )
  );
}

/** The person-bound decision is the only authority to delete protected data. */
export function createProtectedAccountPurge(deps: SyncedAccountDeps) {
  const { localStorage, locks, media } = deps;
  const factory = () => deps.indexedDB ?? indexedDB;
  // Only the tab that authorized this id can confirm the server reply for it.
  const authorizedHere = new Map<
    string,
    { decisionId: string; detached: boolean }
  >();
  const look = (personId: string) =>
    openProtectedGenerationDatabaseToLook({
      indexedDB: factory(),
      localStorage,
      personId,
    });

  const coordinated = async <T>(
    personId: string,
    detached: boolean,
    work: () => Promise<T>
  ): Promise<T | "kept"> => {
    if (locks === null) {
      return "kept";
    }
    const protectedScope = () =>
      lock(locks, protectedGenerationLockName(personId), () =>
        lock(locks, MEDIA_GC_LOCK, () =>
          lock(locks, MEDIA_LOCK, () => lock(locks, SYNC_PEOPLE_LOCK, work))
        )
      );
    if (!detached) {
      return await protectedScope();
    }
    const editing = await withWebLockIfFree(
      locks,
      `${SYNC_EDITING_LOCK_PREFIX}${personId}`,
      protectedScope
    );
    return editing.ran ? editing.value : "kept";
  };

  const captureLegacy = async (personId: string, stamp?: string) => {
    const [database, registry, uploads] = await Promise.all([
      fingerprintSignOutLegacyDatabase({
        indexedDB: factory(),
        personId,
        stamp,
      }),
      fingerprintSignOutRegistry(localStorage, personId),
      fingerprintSignOutUploads(media, personId),
    ]);
    return { database, registry, uploads };
  };

  const matches = async (
    db: IDBDatabase,
    decision: ProtectedGenerationPurge
  ) => {
    const [protectedFingerprint, legacy] = await Promise.all([
      fingerprintSignOutDatabase(db, PROTECTED_DATA),
      captureLegacy(decision.personId),
    ]);
    const expected = decision.legacyFingerprint;
    return (
      protectedFingerprint === decision.protectedFingerprint &&
      legacy.database === expected.database &&
      legacy.registry === expected.registry &&
      legacy.uploads === expected.uploads
    );
  };

  const authorize = async (
    personId: string,
    detached: boolean,
    mayDiscard: () => Promise<boolean>
  ): Promise<"authorized" | "kept" | "legacy"> => {
    const current = await look(personId);
    if (current === null) {
      return (await mayDiscard()) ? "legacy" : "kept";
    }
    current.close();
    return await coordinated(personId, detached, async () => {
      const opened = await look(personId);
      if (opened === null) {
        return "kept";
      }
      try {
        if (!(await mayDiscard())) {
          return "kept";
        }
        const before = await purgeDecision(opened.db, personId);
        const decisionId = crypto.randomUUID();
        const [protectedFingerprint, legacyFingerprint] = await Promise.all([
          fingerprintSignOutDatabase(opened.db, PROTECTED_DATA),
          captureLegacy(personId, crypto.randomUUID()),
        ]);
        const decision: ProtectedGenerationPurge = {
          personId,
          world: PROTECTED_GENERATION_PURGE_WORLD,
          decisionId,
          protectedFingerprint,
          legacyFingerprint,
          confirmed: false,
          progress: "authorized",
        };
        await inProtectedGenerationTransaction(
          opened.db,
          [PURGE],
          async (tx) => {
            const store = protectedGenerationStore(tx, PURGE, { personId });
            if (before !== null) {
              await store.delete([before.world, before.decisionId]);
            }
            await store.put(decision);
          }
        );
        authorizedHere.set(personId, { decisionId, detached });
        return "authorized";
      } finally {
        opened.close();
      }
    });
  };

  const advance = async (db: IDBDatabase, first: ProtectedGenerationPurge) => {
    let decision = first;
    const { personId } = decision;
    if (!(decision.confirmed && (await matches(db, decision)))) {
      return false;
    }
    if (decision.progress === "authorized") {
      await deleteDatabase(factory(), syncDatabaseName(personId));
      decision = {
        ...decision,
        progress: "database",
        legacyFingerprint: { ...decision.legacyFingerprint, database: null },
      };
      await writePurgeDecision(db, decision);
    }
    if (decision.progress === "database") {
      if (!(await matches(db, decision))) {
        return false;
      }
      await dropQueuedUploads({ stores: media, locks: null, personId });
      decision = {
        ...decision,
        progress: "uploads",
        legacyFingerprint: {
          ...decision.legacyFingerprint,
          uploads: await fingerprintSignOutUploads(media, personId),
        },
      };
      await writePurgeDecision(db, decision);
    }
    if (decision.progress === "uploads") {
      if (!(await matches(db, decision))) {
        return false;
      }
      await updateSyncPerson(localStorage, null, personId, (entry) => ({
        ...EMPTY_SYNC_PERSON,
        notMine: entry.notMine,
        legacySkipped: entry.legacySkipped,
      }));
      decision = {
        ...decision,
        progress: "registry",
        legacyFingerprint: {
          ...decision.legacyFingerprint,
          registry: await fingerprintSignOutRegistry(localStorage, personId),
        },
      };
      await writePurgeDecision(db, decision);
    }
    return await matches(db, decision);
  };

  const finish = async (
    personId: string,
    detached: boolean,
    confirmation?: string
  ): Promise<"forgotten" | "kept"> =>
    await coordinated(personId, detached, async () => {
      const opened = await look(personId);
      if (opened === null) {
        return "kept";
      }
      try {
        let decision = await purgeDecision(opened.db, personId);
        if (decision === null) {
          return "kept";
        }
        if (confirmation !== undefined) {
          if (decision.decisionId !== confirmation) {
            return "kept";
          }
          decision = { ...decision, confirmed: true };
          await writePurgeDecision(opened.db, decision);
        }
        if (!(await advance(opened.db, decision))) {
          return "kept";
        }
      } finally {
        opened.close();
      }
      await deleteDatabase(
        factory(),
        protectedGenerationDatabaseName(personId)
      );
      localStorage.removeItem(protectedGenerationDiscoveryKey(personId));
      return "forgotten";
    });

  return {
    authorize,
    cancel: () => authorizedHere.clear(),
    complete: async (personId: string) => {
      const authorization = authorizedHere.get(personId);
      if (authorization === undefined) {
        return "kept";
      }
      authorizedHere.delete(personId);
      await deps.closeOwnTab(personId, { forGood: true });
      return await finish(
        personId,
        authorization.detached,
        authorization.decisionId
      );
    },
    recover: async (personId: string) => await finish(personId, true),
    invalidate: async (personId: string) =>
      await coordinated(personId, true, async () => {
        const opened = await look(personId);
        if (opened === null) {
          return;
        }
        try {
          const decision = await purgeDecision(opened.db, personId);
          if (decision !== null) {
            await inProtectedGenerationTransaction(opened.db, [PURGE], (tx) =>
              protectedGenerationStore(tx, PURGE, { personId }).delete([
                decision.world,
                decision.decisionId,
              ])
            );
          }
        } finally {
          opened.close();
        }
      }),
  };
}
