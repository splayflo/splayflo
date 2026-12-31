import type { SyncCore, SyncCoreStore, SyncEvent } from "@splayflo/sync";
import type { GenerationCapability } from "@splayflo/wire";
import type { AppDatabase } from "@/core/db/types";
import type { MediaStore } from "@/domains/muse/media/types";

/** What the muse domain syncs with: the exchange core, and the world and store id the stream's `open` names. */
export type SyncDeps = {
  core: SyncCore;
  /** `readMuseWorld`: `MUSE_WORLD`, or `local-<store id>` outside production. */
  world: string;
  /** The database's sync store id, read once at boot. */
  storeId: string;
  generation?: GenerationCapability;
  handoffLegacy?: (personId: string, canvasId: string) => SyncEvent[];
};

/** What one cleanup pass (`runSyncCleanup`, spec §11 step 4) works with. */
export type SyncCleanupDeps = {
  /** Read for `sync_docs` rows and written for `sync_cleanup`; documents change only through `core`. */
  db: AppDatabase;
  store: Pick<
    SyncCoreStore,
    | "people"
    | "storeId"
    | "pruneVersions"
    | "versionReferences"
    | "versionCanvasStates"
    | "versionCanvasIds"
  >;
  core: Pick<SyncCore, "read" | "remove" | "relist" | "purge">;
  media: Pick<MediaStore, "heldBy" | "release">;
  /** The pass's time: when a subject was first found unused, and what is due. */
  now: () => number;
  /** Sends the events of a removal or a relisting to the person's streams. */
  announce: (event: SyncEvent) => void;
  /** Lets other work run between batches of documents. */
  yieldNow: () => Promise<void>;
  /** True ends the pass at the next batch or person. */
  stopped: () => boolean;
};

/** What a pass did for one person: the counts its `sync cleanup <personId>` line logs. */
export type SyncCleanupCounts = {
  personId: string;
  /** Versions past keeping deleted, with their document rows. */
  prunedVersions: number;
  /** The person's held files no live document of theirs references. */
  unusedFiles: number;
  /** Store files deleted: due files no one else held. */
  deletedFiles: number;
  /** Published pages no live document or kept version of theirs holds. */
  unusedPages: number;
  /** Published pages taken down: due pages still held by nothing. */
  removedPages: number;
  /** Orphan histories and unlisted canvases found this pass. */
  unusedDocs: number;
  removedHistories: number;
  relistedCanvases: number;
  /** Deleted documents whose content was purged. */
  purgedDocs: number;
  durationMs: number;
};

/** What one pass answers. */
export type SyncCleanupResult = {
  /** Each person the pass reached, with the counts their line logs. */
  people: SyncCleanupCounts[];
  /**
   * Each person whose cleaning failed, once, in pass order (logged `sync
   * cleanup failed <personId>`): one whose cleaning threw, who has no counts,
   * and one whose release failed, who has.
   */
  failed: string[];
};
