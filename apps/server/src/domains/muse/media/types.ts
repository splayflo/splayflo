import type { StoredMediaType } from "@splayflo/wire";
import type { AppDatabase } from "@/core/db/types";

export type MediaStoreDeps = {
  db: AppDatabase;
  /** `MUSE_MEDIA_DIR/store`: the shard folders, and `tmp/` for files on their way in. */
  dir: string;
  now: () => number;
  /** Bytes available to the store's disk (`readFreeBytes`); a rejection counts as none. */
  freeBytes: () => Promise<number>;
};

/** A readable file's place and facts. */
export type StoredMediaFile = {
  path: string;
  mediaType: StoredMediaType;
  byteLength: number;
};

/** Every query and file operation of the media store. */
export type MediaStore = {
  /** Creates store/ and store/tmp/, and empties store/tmp/. */
  prepare: () => Promise<void>;
  /** For each asked hash, the people with a holder row. Reads rows only: no file is touched. */
  holders: (
    hashes: readonly string[]
  ) => Promise<ReadonlyMap<string, readonly string[]>>;
  /** The asked hashes whose file is readable. */
  readable: (hashes: readonly string[]) => Promise<ReadonlySet<string>>;
  /** A readable file's place and facts, or undefined. */
  open: (hash: string) => Promise<StoredMediaFile | undefined>;
  /**
   * Streams, hashes, types and places an upload, then gives the person a
   * holder row. Rejects when the body fails to arrive, leaving no file.
   */
  put: (
    personId: string,
    hash: string,
    body: ReadableStream<Uint8Array>,
    commitHolder?: (commit: () => void) => void
  ) => Promise<PutOutcome>;
  /** Files a published run result for its owner. Never throws. */
  fileResult: (args: {
    ownerId: string;
    path: string;
    sha256: string;
  }) => Promise<FileOutcome>;
  /** The hashes the person has a holder row for, in hash order. Reads rows only. */
  heldBy: (personId: string) => Promise<string[]>;
  /**
   * Deletes the person's holder row of each hash. For the hash's last holder
   * the store file goes first (never a job's own file), and then, in one
   * transaction, the holder row and the `media_files` row. A hash the person
   * does not hold or a generation has pinned is left as it is. Cleanup may
   * supply a synchronous reference check to run under the hash lock.
   * Answers how many holder rows and how many `media_files` rows went.
   */
  release: (
    personId: string,
    hashes: readonly string[],
    canRelease?: (hash: string) => boolean
  ) => Promise<{ released: number; deleted: number }>;
};

export type GenerationMediaStore = MediaStore & {
  /** Shares the locks used by put, filing and release. Never enter with a SQL write transaction open. */
  withHashLocks: <T>(
    hashes: readonly string[],
    task: () => Promise<T>
  ) => Promise<T>;
};

/**
 * One task at a time per key (`createKeyedLock`): the media store runs each
 * hash's check-place-record and its release under it.
 */
export type KeyedLock = {
  run: <T>(key: string, task: () => Promise<T>) => Promise<T>;
};

export type PutOutcome =
  | { ok: true }
  | {
      ok: false;
      code:
        | "hash_mismatch"
        | "payload_too_large"
        | "unsupported_media_type"
        | "insufficient_storage";
    };

/**
 * Files a published run result in the media store for the job's owner
 * (`createFileJobResult`). Never throws: a filing that fails is logged, and the
 * browser's upload covers the file.
 */
export type FileJobResult = (args: {
  jobId: string;
  path: string;
  sha256: string;
}) => Promise<void>;

/** "stored": the file was placed; "already-stored": a readable copy was there, and only the rows were added. */
export type FileOutcome =
  | "stored"
  | "already-stored"
  | "unsupported-type"
  | "below-floor"
  | "failed";
