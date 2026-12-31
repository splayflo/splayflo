import type { SyncedFlowStorage } from "@splayflo/flow";
import { toast } from "@splayflo/uikit";
import { API_BASE } from "@/components/Flow/apiBase";
import { createMuseGenerationTransport } from "@/components/Flow/generation/createMuseGenerationTransport";
import { museEventStream } from "@/events/museEventStream";
import { museSession } from "@/session/museSession";
import { reloadWhenOnline } from "@/session/reloadWhenOnline";
import type { LocalReaderAdmission, MuseSession } from "@/session/types";
import { createMuseMediaRemote } from "./createMuseMediaRemote";
import { createMuseStorage, type MuseStorageDeps } from "./createMuseStorage";
import { createMuseSyncRemote } from "./createMuseSyncRemote";
import { legacyStorage } from "./legacyStorage";
import { readSyncDeviceLabel } from "./readSyncDeviceLabel";

const LOOPBACK_API =
  /^https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?\/?$/;
const protectedMockMode =
  import.meta.env.DEV === true &&
  import.meta.env.PUBLIC_MUSE_PROTECTED_GENERATION_LOCAL === "1" &&
  LOOPBACK_API.test(API_BASE);
// The deployed build uses the same origin for Muse and its authenticated API.
// The transport still waits for the server to advertise the protected protocol.
const protectedMode =
  protectedMockMode || (import.meta.env.PROD === true && API_BASE === "");
const legacyMockMode =
  import.meta.env.DEV === true &&
  import.meta.env.PUBLIC_MUSE_GENERATION_LOCAL === "1" &&
  import.meta.env.PUBLIC_MUSE_PROTECTED_GENERATION_LOCAL !== "1";

const isCurrentPerson = (personId: string) => {
  const state = museSession.$state.get();
  return (
    state.kind === "signed-in" &&
    state.me.id === personId &&
    museSession.tabPersonId() === personId
  );
};

export const museGenerationTransport = createMuseGenerationTransport({
  storage: () => museStorage,
  session: () => museSession,
  events: () => museEventStream,
  onConnectivityChange(listener) {
    window.addEventListener("online", listener);
    window.addEventListener("offline", listener);
    return () => {
      window.removeEventListener("online", listener);
      window.removeEventListener("offline", listener);
    };
  },
  allowServer: protectedMode || legacyMockMode,
  protectedOutbox: protectedMode
    ? {
        open: (scope) => museStorage.generation.openProtected(scope),
        readInput: (input) => museStorage.generation.readProtectedInput(input),
        send: (options) => museStorage.generation.send(options),
      }
    : undefined,
  hasRetainedGeneration: legacyMockMode
    ? undefined
    : (world) => museStorage.generation.hasRetainedGeneration(world),
  mediaFor: (personId, world) =>
    createMuseMediaRemote({
      personId: () => personId,
      world,
      authentication: () => museSession,
    }),
});

/**
 * Muse's one storage object (sync spec §12, "Storage"): the person's
 * canvases in the synced kind, in a module of its own so code outside React
 * can reach it as well as `main.tsx`. `navigator.locks` is typed as always
 * there, but an insecure origin or a browser without Web Locks leaves it
 * undefined; storage then acts as if it held every lock.
 *
 * It is built while this module loads, inside the import cycle museStorage
 * → sync remote → stream → session → museStorage: the session, the tab's
 * event stream and the person for the media go in as functions, so nothing
 * here reads `museSession` or `museEventStream` while they may still be
 * loading. Building it opens nothing; its first use starts it. The canvases
 * this browser kept before sync are read through `legacyStorage`.
 */
const storageOptions: MuseStorageDeps = {
  localStorage: window.localStorage,
  locks: navigator.locks ?? null,
  now: () => Date.now(),
  session: () => museSession,
  remote: createMuseSyncRemote({
    events: () => museEventStream,
    personId: () => museSession.tabPersonId(),
    authentication: () => museSession,
    syncAuthority: museGenerationTransport.syncAuthority,
    onUpgradeRequired: museGenerationTransport.syncUpgradeRequired,
    onListen: museGenerationTransport.start,
  }),
  generation: {
    protectedOutbox: protectedMode
      ? {
          allowOpening: true,
          authenticateOpen: museGenerationTransport.authenticateProtectedOpen,
          isCurrentPerson,
        }
      : legacyMockMode
        ? undefined
        : { allowOpening: false, isCurrentPerson },
    session: museGenerationTransport.session,
    remote: museGenerationTransport.remote,
    isReadOnly: museGenerationTransport.isReadOnly,
    isReadOnlyAtOpen: museGenerationTransport.isReadOnlyAtOpen,
    onEditingModeChange: museGenerationTransport.onEditingModeChange,
  },
  mediaRemote: createMuseMediaRemote({
    personId: () => museSession.tabPersonId(),
    authentication: () => museSession,
  }),
  legacy: legacyStorage,
  // The label a version is saved under (versions spec §8), read at each marked
  // request and each restore.
  device: readSyncDeviceLabel,
  // Every reload the storage asks for (a sign-out's end or cancel heard while
  // parked, the person's database deleted under it) waits for the browser to
  // be online, so a parked tab never lands on the browser's offline page.
  reload: reloadWhenOnline,
  notify: (text) => {
    toast.warning(text);
  },
};

export const museStorage: SyncedFlowStorage = createMuseStorage(storageOptions);

/** Opens only the saved account named by this admission attempt. */
export function createMuseOfflineReader(
  reader: LocalReaderAdmission,
  session: MuseSession,
  signal: AbortSignal
): SyncedFlowStorage {
  const { scope } = reader.grant.state;
  return createMuseStorage({
    ...storageOptions,
    session: () => session,
    localOnly: {
      ...scope,
      signal: AbortSignal.any([signal, reader.signal]),
      recheck: async () =>
        reader.person.id === scope.personId &&
        (await session.isCurrentLocalReader(reader)),
      onInvalidated: () => session.invalidateLocalReader(reader),
    },
  });
}
