import { countQueuedUploads } from "@/storage/local/media/countQueuedUploads";
import { dropQueuedUploads } from "@/storage/local/media/dropQueuedUploads";
import { getAsset } from "@/storage/local/media/getAsset";
import type { MediaStores } from "@/storage/local/media/types";
import type { PendingCount } from "@/storage/types";
import { EMPTY_SYNC_PERSON, SYNC_EDITING_LOCK_PREFIX } from "./constants";
import { createProtectedAccountPurge } from "./createProtectedAccountPurge";
import { listProtectedGenerationPeople } from "./listProtectedGenerationPeople";
import { openPersonDatabaseToLook } from "./openPersonDatabaseToLook";
import { openProtectedGenerationDatabaseToLook } from "./openProtectedGenerationDatabaseToLook";
import { openSyncDatabaseToLook } from "./openSyncDatabaseToLook";
import { protectedGenerationLockName } from "./protectedGenerationLockName";
import { readDatabasePending } from "./readDatabasePending";
import { readProtectedGenerationSummary } from "./readProtectedGenerationSummary";
import { readSyncRegistry } from "./readSyncRegistry";
import { syncDatabaseName } from "./syncDatabaseName";
import type {
  AccountHandle,
  DatabasePending,
  SyncedAccountDeps,
} from "./types";
import { updateSyncPerson } from "./updateSyncPerson";
import { withWebLockIfFree } from "./withWebLockIfFree";

const NOTHING_PENDING = {
  changes: 0,
  uploads: 0,
  runs: 0,
  offerDue: false,
  refused: 0,
} satisfies PendingCount;

const NOTHING_IN_A_DATABASE = {
  changes: 0,
  runs: 0,
  generationCommands: 0,
  offerDue: false,
  refusedReferenced: new Set<string>(),
} satisfies DatabasePending;

/**
 * Deletes the person's database. Every connection to it closes on
 * `versionchange` (§6), so the delete waits only for them to go.
 */
function deleteDatabase(factory: IDBFactory, personId: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = factory.deleteDatabase(syncDatabaseName(personId));
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

/** Nothing pendingFor counts: what `forget` with `onlyIfClean` asks for. */
function isClean(count: PendingCount): boolean {
  return (
    count.changes === 0 &&
    count.uploads === 0 &&
    count.runs === 0 &&
    (count.generationCommands ?? 0) === 0 &&
    !count.offerDue &&
    count.refused === 0
  );
}

/** How many of the hashes this device still holds a readable blob of. */
async function countHeld(
  media: MediaStores,
  hashes: ReadonlySet<string>
): Promise<number> {
  let held = 0;
  for (const hash of hashes) {
    held += (await getAsset(media, hash)) === undefined ? 0 : 1;
  }
  return held;
}

/**
 * The synced kind's `account` (sync spec §7, `AccountHandle`), from this
 * device alone:
 * - `pendingFor(personId)` waits for the refusals reported so far to be
 *   recorded, then reads the person's database (`readDatabasePending`): this
 *   tab's own connection when it is the person's tab and up, else a
 *   read-only look (`openPersonDatabaseToLook`: a database the registry
 *   says exists, or one `indexedDB.databases()` lists whatever the entry
 *   says; nothing otherwise, never creating one), closed at once. A
 *   `databases()` that rejects rejects the count: a failed read is not "no
 *   such database".
 *   It starts no tab and asks no server. `uploads` counts the person's
 *   upload queue entries, parked included, each file once; `refused` the
 *   refused files a document of theirs refers to that this device still
 *   holds.
 * - `notMine`, `setNotMine`, `legacySkipped` and `addLegacySkipped` read and
 *   change the signed-in person's registry entry (`updateSyncPerson`, under
 *   the registry's Web Lock), which outlives their database.
 * - `forget(personId, { onlyIfClean })` (§6, §12): with `onlyIfClean`, a
 *   person `pendingFor` finds anything for (offerDue included) is "kept",
 *   untouched, and a count that fails rejects, touching nothing. Otherwise,
 *   in this order: the entry is marked `forgetting`
 *   (a registry write that fails rejects, and nothing else happens); this
 *   storage's own tab, when it is theirs, is closed with no reload, for good
 *   (`closeOwnTab`); the database is deleted (every other connection closes
 *   on `versionchange`, and that tab reloads); their upload-queue entries
 *   are dropped; and the entry is emptied but for `notMine` and
 *   `legacySkipped`, so `hasDatabase` is false (an entry left with nothing
 *   is dropped). A step that fails rejects, and the `forgetting` mark makes
 *   the next `recover` finish it.
 * - `recover(signedIn)` (§12): every entry marked `forgetting` is forgotten
 *   again first. Then, for each entry marked `signingOut`: when a shared
 *   `ifAvailable` request for the person's editing lock answers none
 *   (`editing.underWay`), a sign-out is under way: the mark stays and this
 *   tab shows "Signing out…" (`$signingOut`), waiting for the lock; else the
 *   signed-in person's mark is cleared (the sign-out never reached the
 *   server); else a `cleared` mark's person is forgotten (no server is
 *   asked); else the mark is cleared and the database kept. Once it forgot
 *   anyone (a `forgetting` entry forgotten again, or a `cleared` mark's
 *   person), it starts the cleanup pass once
 *   (`collectGarbage({ grace: 0, force: true })`) without waiting for it (a
 *   failure is logged). It answers the people it forgot, each once. Without
 *   Web Locks no sign-out is taken to be under way. Its forgets close this
 *   storage's tab when it is theirs, but not for good. A step that fails
 *   rejects: the start-up that runs it fails, and the next use tries again.
 * - `$signingOut` is the editing lock's; `beginSignOut`, `clearSignOut` and
 *   `cancelSignOut` are the tab's side of sign-out (`createTabSignOut`).
 * - `pending()` (§7) asks the server first (`askServer`: the tab's push now,
 *   waited for at most `SYNC_PENDING_PUSH_MS`, then an offer pass, §11),
 *   then answers `pendingFor` the signed-in person, `checked` false when the
 *   offer pass could not ask the server. Before the person resolves it
 *   answers zeros, checked, at once.
 * - When protected generation is configured, the account also checks both
 *   legacy layouts and the protected pending identities. Protected cleanup
 *   requires an exact decision confirmed after auth. Saved legacy markers
 *   do not authorize removing protected or unreadable generation work.
 */
export function createSyncedAccount(deps: SyncedAccountDeps): AccountHandle {
  const { localStorage, locks, media, person, editing } = deps;
  const purge = deps.protectedGeneration
    ? createProtectedAccountPurge(deps)
    : null;
  const protectedInput = (personId: string) => ({
    indexedDB: deps.indexedDB ?? indexedDB,
    localStorage,
    personId,
  });
  const legacyReader = (db: IDBDatabase, personId: string) =>
    readDatabasePending(
      db,
      deps.deviceId(),
      purge === null ? undefined : personId
    );

  const readDatabase = async (personId: string): Promise<DatabasePending> => {
    const own = deps.openDatabase(personId);
    if (own !== null) {
      return await legacyReader(own, personId);
    }
    const factory = deps.indexedDB ?? indexedDB;
    const look =
      purge === null
        ? await openPersonDatabaseToLook({
            indexedDB: factory,
            localStorage,
            personId,
          })
        : await openSyncDatabaseToLook(factory, syncDatabaseName(personId));
    if (look === null) {
      return NOTHING_IN_A_DATABASE;
    }
    try {
      return await legacyReader(look.db, personId);
    } finally {
      look.close();
    }
  };

  const pendingFor = async (personId: string): Promise<PendingCount> => {
    await deps.refusalsRecorded();
    const [legacy, protectedGeneration] = await Promise.all([
      readDatabase(personId),
      purge === null
        ? null
        : readProtectedGenerationSummary(protectedInput(personId)),
    ]);
    const { changes, runs, offerDue, refusedReferenced } = legacy;
    const generationCommands =
      protectedGeneration === null
        ? legacy.generationCommands
        : new Set([
            ...(legacy.generationIdentities ?? []),
            ...protectedGeneration.identities,
          ]).size;
    return {
      changes,
      uploads: await countQueuedUploads(media, personId),
      runs,
      ...(generationCommands === 0 ? {} : { generationCommands }),
      offerDue,
      refused: await countHeld(media, refusedReferenced),
    };
  };

  const entryOf = async () =>
    readSyncRegistry(localStorage).get(await person());

  /** `forget`'s steps after its check, in their order (above). */
  const forgetPerson = async (
    personId: string,
    forGood: boolean
  ): Promise<void> => {
    await updateSyncPerson(localStorage, locks, personId, (entry) => ({
      ...entry,
      forgetting: true,
    }));
    await deps.closeOwnTab(personId, { forGood });
    await deleteDatabase(deps.indexedDB ?? indexedDB, personId);
    await dropQueuedUploads({ stores: media, locks, personId });
    await updateSyncPerson(localStorage, locks, personId, (entry) => ({
      ...EMPTY_SYNC_PERSON,
      notMine: entry.notMine,
      legacySkipped: entry.legacySkipped,
    }));
  };

  const keptFromPurge = async (personId: string) => {
    const opened = await openProtectedGenerationDatabaseToLook(
      protectedInput(personId)
    );
    opened?.close();
    return opened !== null;
  };

  const forgetUnderProtection = async (
    personId: string,
    options: { forGood: boolean; onlyIfClean: boolean; oldMark?: boolean }
  ): Promise<"kept" | "forgotten"> => {
    const remove = async () => {
      const result = await withWebLockIfFree(
        locks,
        protectedGenerationLockName(personId),
        async () => {
          if (await keptFromPurge(personId)) {
            return "kept";
          }
          if (
            options.oldMark &&
            (await readDatabase(personId)).generationCommands > 0
          ) {
            return "kept";
          }
          if (options.onlyIfClean && !isClean(await pendingFor(personId))) {
            return "kept";
          }
          await forgetPerson(personId, options.forGood);
          return "forgotten";
        }
      );
      return result.ran ? result.value : "kept";
    };
    if (options.forGood && !options.onlyIfClean) {
      return await remove();
    }
    const coordinated = await withWebLockIfFree(
      locks,
      `${SYNC_EDITING_LOCK_PREFIX}${personId}`,
      remove
    );
    return coordinated.ran ? coordinated.value : "kept";
  };

  const recoveredCleanup = (forgotten: Set<string>) => {
    if (forgotten.size > 0) {
      deps.collectGarbage({ grace: 0, force: true }).catch((error: unknown) => {
        console.warn(
          "flow: the cleanup pass after a finished sign-out failed; the next pass runs it",
          error
        );
      });
    }
    return [...forgotten];
  };

  const recoverWithProtection = async (
    signedIn: string | null,
    protectedPurge: NonNullable<typeof purge>
  ): Promise<string[]> => {
    const forgotten = new Set<string>();
    if (signedIn === null) {
      for (const personId of await listProtectedGenerationPeople(
        deps.indexedDB ?? indexedDB,
        localStorage
      )) {
        try {
          if ((await protectedPurge.recover(personId)) === "forgotten") {
            forgotten.add(personId);
          }
        } catch (error) {
          console.warn(
            "flow: protected sign-out recovery preserved unreadable storage",
            error
          );
        }
      }
    } else {
      try {
        await protectedPurge.invalidate(signedIn);
      } catch (error) {
        console.warn(
          "flow: this person's old sign-out decision could not be read",
          error
        );
      }
    }
    for (const [personId, entry] of readSyncRegistry(localStorage)) {
      const mark = entry.signingOut;
      if (
        (!entry.forgetting && mark === null) ||
        (signedIn !== null && signedIn !== personId) ||
        (await editing.underWay(personId))
      ) {
        continue;
      }
      if (signedIn === null && (entry.forgetting || mark?.cleared)) {
        try {
          const result = await forgetUnderProtection(personId, {
            forGood: false,
            onlyIfClean: false,
            oldMark: true,
          });
          if (result === "forgotten") {
            forgotten.add(personId);
          }
        } catch (error) {
          console.warn(
            "flow: cached sign-out recovery preserved unreadable storage",
            error
          );
        }
        continue;
      }
      if (personId === signedIn || !(await keptFromPurge(personId))) {
        await updateSyncPerson(localStorage, locks, personId, (current) => ({
          ...current,
          signingOut: null,
          forgetting: false,
        }));
      }
    }
    return recoveredCleanup(forgotten);
  };

  const recover = async (signedIn: string | null): Promise<string[]> => {
    if (purge !== null) {
      return await recoverWithProtection(signedIn, purge);
    }
    // A forget finished again may be a sign-out's step 5 cut off after its
    // mark: its forced pass never ran, so it runs here too.
    const forgotten = new Set<string>();
    for (const [personId, entry] of readSyncRegistry(localStorage)) {
      if (entry.forgetting) {
        await forgetPerson(personId, false);
        forgotten.add(personId);
      }
    }
    for (const [personId, entry] of readSyncRegistry(localStorage)) {
      const mark = entry.signingOut;
      if (mark === null || (await editing.underWay(personId))) {
        continue;
      }
      if (personId !== signedIn && mark.cleared) {
        await forgetPerson(personId, false);
        forgotten.add(personId);
      } else {
        await updateSyncPerson(localStorage, locks, personId, (current) => ({
          ...current,
          signingOut: null,
        }));
      }
    }
    return recoveredCleanup(forgotten);
  };

  return {
    pending: async () => {
      const asked = await deps.askServer();
      if (asked === null) {
        return { ...NOTHING_PENDING, checked: true };
      }
      return { ...(await pendingFor(asked.personId)), checked: asked.checked };
    },
    pendingFor,
    notMine: async () => (await entryOf())?.notMine === true,
    setNotMine: async () => {
      await updateSyncPerson(localStorage, locks, await person(), (entry) => ({
        ...entry,
        notMine: true,
      }));
    },
    legacySkipped: async () => (await entryOf())?.legacySkipped ?? [],
    addLegacySkipped: async (canvasIds) => {
      await updateSyncPerson(localStorage, locks, await person(), (entry) => ({
        ...entry,
        legacySkipped: [...new Set([...entry.legacySkipped, ...canvasIds])],
      }));
    },
    $signingOut: editing.$signingOut,
    beginSignOut: deps.signOut.beginSignOut,
    clearSignOut: deps.signOut.clearSignOut,
    cancelSignOut: async () => {
      purge?.cancel();
      await deps.signOut.cancelSignOut();
    },
    ...(purge === null
      ? {}
      : {
          authorizeSignOut: async (
            personId: string,
            options: { onlyIfClean: boolean; detached?: boolean }
          ) =>
            await purge.authorize(
              personId,
              options.detached === true,
              async () =>
                !options.onlyIfClean || isClean(await pendingFor(personId))
            ),
          completeSignOut: purge.complete,
        }),
    forget: async (personId, options) => {
      if (purge !== null) {
        return await forgetUnderProtection(personId, {
          forGood: true,
          onlyIfClean: options?.onlyIfClean === true,
        });
      }
      if (
        options?.onlyIfClean === true &&
        !isClean(await pendingFor(personId))
      ) {
        return "kept";
      }
      await forgetPerson(personId, true);
      return "forgotten";
    },
    recover,
  };
}
