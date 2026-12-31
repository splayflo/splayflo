import {
  createFieldClassifier,
  createSyncedFlowStorage,
  type SyncedFlowStorage,
  type SyncedFlowStorageOptions,
} from "@splayflo/flow";
import type { MuseSession } from "@/session/types";
import { CHANGE_REFUSED_TEXT } from "./constants";

/** What the storage asks the session: who is signed in, once per page. */
export type MuseStorageSession = Pick<
  MuseSession,
  "whenSignedIn" | "whenKnown"
>;

export type MuseStorageDeps = Omit<
  SyncedFlowStorageOptions,
  "person" | "signedIn" | "fields" | "device"
> & {
  /**
   * This device's label (versions spec §8), read at each marked request and
   * each restore. Required here, unlike flow's option, so a storage built
   * without one fails the type check instead of saving every version as
   * "Another device".
   */
  device: () => string;
  /**
   * This tab's session, asked for only inside the storage's functions:
   * `museSession` and this storage's module import each other (sync spec
   * §12, the import cycle).
   */
  session: () => MuseStorageSession;
  /** Shows the refused-change toast; called once per storage, one per page. */
  notify: (text: string) => void;
};

/**
 * Muse's storage (sync spec §12, "Storage"): the synced kind, signed in as
 * the session's person. `person` and `signedIn` are the session's own
 * promises, one each for the page, so `account.pending()` counts a person the
 * session already named (§7). `fields` is Muse's field classifier, built
 * from Muse's registry over this storage's media on its first call; the
 * registry module is reached through a dynamic `import()`, since it imports
 * the generative adapter, which reaches this storage through the session.
 * The first change the server refuses on this page raises one toast;
 * later ones raise none. The storage runs `account.recover` itself at its
 * first use (§7).
 */
export function createMuseStorage({
  session,
  notify,
  ...options
}: MuseStorageDeps): SyncedFlowStorage {
  const storage = createSyncedFlowStorage({
    ...options,
    person: () => session().whenSignedIn(),
    signedIn: () => session().whenKnown(),
    fields: async () => {
      const { createMuseFlowRegistry } = await import(
        "@/components/Flow/flowRegistry"
      );
      return createFieldClassifier(
        createMuseFlowRegistry({ media: storage.media })
      );
    },
  });
  if (options.localOnly !== undefined) {
    return storage;
  }
  let refusalShown = false;
  storage.sync.onChangeRefused(() => {
    if (!refusalShown) {
      refusalShown = true;
      notify(CHANGE_REFUSED_TEXT);
    }
  });
  return storage;
}
