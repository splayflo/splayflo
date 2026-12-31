import { randomUUID } from "node:crypto";
import { link, mkdir, readdir, rename, rm, stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import { MAX_STORED_MEDIA_BYTES, type StoredMediaType } from "@splayflo/wire";
import { and, asc, eq, inArray } from "drizzle-orm";
import {
  generationAssets,
  type MEDIA_HOLDER_SOURCES,
  mediaFiles,
  mediaHolders,
} from "@/core/db/schema";
import { logEvent } from "@/core/logEvent";
import {
  MEDIA_FREE_SPACE_FLOOR_BYTES,
  MEDIA_SNIFF_BYTES,
} from "@/domains/muse/constants";
import { fsyncPath } from "@/utils/fsyncPath";
import { getErrorMessage } from "@/utils/getErrorMessage";
import { sniffMediaMime } from "@/utils/sniffMediaMime";
import { createKeyedLock } from "./createKeyedLock";
import { isAudioOnlyMp4 } from "./isAudioOnlyMp4";
import { isUnavailableMediaFile } from "./isUnavailableMediaFile";
import { storePathFor } from "./storePathFor";
import type {
  GenerationMediaStore,
  MediaStoreDeps,
  StoredMediaFile,
} from "./types";

type HolderSource = (typeof MEDIA_HOLDER_SOURCES)[number];

/** An upload as it reached the temporary file, or the moment it grew too large. */
type Received =
  | { kind: "too_large" }
  | { kind: "received"; sha256: string; byteLength: number; head: Uint8Array };

/** The file's size on disk, or undefined when it is not there. */
async function sizeOf(path: string): Promise<number | undefined> {
  try {
    const entry = await stat(path);
    return entry.isFile() ? entry.size : undefined;
  } catch (cause) {
    if (!isUnavailableMediaFile(cause)) {
      throw cause;
    }
  }
}

/**
 * Streams a body into `tempPath`, hashing and counting as it goes, and keeps
 * its first `MEDIA_SNIFF_BYTES` aside. Past `MAX_STORED_MEDIA_BYTES` it stops
 * reading. A body that breaks off rejects.
 */
async function receive(
  body: ReadableStream<Uint8Array>,
  tempPath: string
): Promise<Received> {
  const writer = Bun.file(tempPath).writer();
  const reader = body.getReader();
  const hasher = new Bun.CryptoHasher("sha256");
  const head = new Uint8Array(MEDIA_SNIFF_BYTES);
  let byteLength = 0;
  try {
    while (true) {
      const next = await reader.read();
      if (next.done) {
        break;
      }
      const chunk = next.value;
      if (byteLength < MEDIA_SNIFF_BYTES) {
        head.set(chunk.subarray(0, MEDIA_SNIFF_BYTES - byteLength), byteLength);
      }
      byteLength += chunk.byteLength;
      if (byteLength > MAX_STORED_MEDIA_BYTES) {
        await reader.cancel().catch(() => undefined);
        await Promise.resolve(writer.end()).catch(() => undefined);
        return { kind: "too_large" };
      }
      hasher.update(chunk);
      writer.write(chunk);
    }
  } catch (cause) {
    await reader.cancel().catch(() => undefined);
    await Promise.resolve(writer.end()).catch(() => undefined);
    throw cause;
  }
  await writer.end();
  return {
    kind: "received",
    sha256: hasher.digest("hex"),
    byteLength,
    head: head.subarray(0, Math.min(byteLength, MEDIA_SNIFF_BYTES)),
  };
}

/**
 * The media store: every query and file operation behind the media routes,
 * and the filing of run results. A file counts only while it is on disk with
 * exactly its recorded size, so a file lost or cut short by a crash is
 * missing for every holder, and the next upload of the same bytes puts it
 * back.
 */
export function createMediaStore(deps: MediaStoreDeps): GenerationMediaStore {
  const tempDir = join(deps.dir, "tmp");
  // A hash's check-place-record and its release run one at a time, so a
  // release never deletes a file between another call's check and its rows.
  const lock = createKeyedLock();

  function withHashLocks<T>(hashes: readonly string[], task: () => Promise<T>) {
    const keys = [...new Set(hashes)].sort();
    const acquire = (index: number): Promise<T> => {
      const hash = keys[index];
      return hash === undefined
        ? task()
        : lock.run(hash, () => acquire(index + 1));
    };
    return acquire(0);
  }

  /** The stored file of a hash, when its row says so and its file agrees. */
  async function readStored(
    hash: string
  ): Promise<StoredMediaFile | undefined> {
    const row = deps.db
      .select()
      .from(mediaFiles)
      .where(eq(mediaFiles.hash, hash))
      .get();
    if (row === undefined) {
      return;
    }
    const path = storePathFor(deps.dir, hash);
    return (await sizeOf(path)) === row.byteLength
      ? { path, mediaType: row.mediaType, byteLength: row.byteLength }
      : undefined;
  }

  /** Nothing is added below the floor; a failed reading counts as below. */
  async function hasRoom(): Promise<boolean> {
    try {
      return (await deps.freeBytes()) >= MEDIA_FREE_SPACE_FLOOR_BYTES;
    } catch {
      return false;
    }
  }

  /**
   * Renames a flushed temporary file over the hash's place, replacing a file
   * cut short there, and flushes the folders that changed. A shard folder is
   * made on first use.
   */
  async function place(tempPath: string, hash: string): Promise<void> {
    const path = storePathFor(deps.dir, hash);
    const made = await mkdir(dirname(path), { recursive: true });
    if (made !== undefined) {
      await fsyncPath(deps.dir);
    }
    await rename(tempPath, path);
    await fsyncPath(dirname(path));
  }

  /**
   * Deletes the person's holder row of the hash and, when no holder is left,
   * the file's row, in one transaction. Answers what went: `unheld` when the
   * file's row was deleted.
   */
  function dropRows(
    personId: string,
    hash: string
  ): { released: boolean; unheld: boolean } {
    return deps.db.transaction(
      (tx) => {
        const released =
          tx
            .delete(mediaHolders)
            .where(
              and(
                eq(mediaHolders.personId, personId),
                eq(mediaHolders.hash, hash)
              )
            )
            .returning({ hash: mediaHolders.hash })
            .all().length > 0;
        if (!released) {
          return { released, unheld: false };
        }
        const held = tx
          .select({ personId: mediaHolders.personId })
          .from(mediaHolders)
          .where(eq(mediaHolders.hash, hash))
          .limit(1)
          .get();
        const unheld =
          held === undefined &&
          tx
            .delete(mediaFiles)
            .where(eq(mediaFiles.hash, hash))
            .returning({ hash: mediaFiles.hash })
            .all().length > 0;
        return { released, unheld };
      },
      { behavior: "immediate" }
    );
  }

  /** The file's row, then the person's, each left as it is when already there. */
  function record(
    file: { hash: string; byteLength: number; mediaType: StoredMediaType },
    holder: { personId: string; source: HolderSource }
  ): void {
    const createdAt = deps.now();
    deps.db
      .insert(mediaFiles)
      .values({ ...file, createdAt })
      .onConflictDoNothing()
      .run();
    deps.db
      .insert(mediaHolders)
      .values({ ...holder, hash: file.hash, createdAt })
      .onConflictDoNothing()
      .run();
  }

  return {
    withHashLocks,
    prepare: async () => {
      await mkdir(tempDir, { recursive: true });
      for (const name of await readdir(tempDir)) {
        await rm(join(tempDir, name), { recursive: true, force: true });
      }
    },

    holders: async (hashes) => {
      const holders = new Map<string, string[]>();
      if (hashes.length === 0) {
        return holders;
      }
      const rows = deps.db
        .select({ hash: mediaHolders.hash, personId: mediaHolders.personId })
        .from(mediaHolders)
        .where(inArray(mediaHolders.hash, [...hashes]))
        .all();
      for (const row of rows) {
        holders.set(row.hash, [...(holders.get(row.hash) ?? []), row.personId]);
      }
      return holders;
    },

    readable: async (hashes) => {
      const readable = new Set<string>();
      if (hashes.length === 0) {
        return readable;
      }
      const rows = deps.db
        .select({ hash: mediaFiles.hash, byteLength: mediaFiles.byteLength })
        .from(mediaFiles)
        .where(inArray(mediaFiles.hash, [...hashes]))
        .all();
      const sizes = await Promise.all(
        rows.map((row) => sizeOf(storePathFor(deps.dir, row.hash)))
      );
      rows.forEach((row, index) => {
        if (sizes[index] === row.byteLength) {
          readable.add(row.hash);
        }
      });
      return readable;
    },

    open: (hash) => readStored(hash),

    put: async (personId, hash, body, commitHolder) => {
      if (!(await hasRoom())) {
        return { ok: false, code: "insufficient_storage" };
      }
      const tempPath = join(tempDir, `${randomUUID()}.part`);
      try {
        const received = await receive(body, tempPath);
        if (received.kind === "too_large") {
          return { ok: false, code: "payload_too_large" };
        }
        const sniffed = sniffMediaMime(received.head);
        if (sniffed === undefined) {
          return { ok: false, code: "unsupported_media_type" };
        }
        if (received.sha256 !== hash) {
          return { ok: false, code: "hash_mismatch" };
        }
        // Generic MP4 brands also occur in audio-only files. The completed
        // upload lets the reader find track metadata even after the samples.
        const mediaType =
          sniffed === "video/mp4" && (await isAudioOnlyMp4(tempPath))
            ? "audio/mp4"
            : sniffed;
        await fsyncPath(tempPath);
        await lock.run(hash, async () => {
          // A readable copy already in place stays; the `finally` removes ours.
          if ((await readStored(hash)) === undefined) {
            await place(tempPath, hash);
          }
          const commit = () =>
            record(
              { hash, byteLength: received.byteLength, mediaType },
              { personId, source: "upload" }
            );
          try {
            if (commitHolder) {
              commitHolder(commit);
            } else {
              commit();
            }
          } catch (error) {
            // A revoked upload can lose authority between streaming and this commit.
            // Keep a repaired file when its preexisting row belongs to another holder.
            if (
              !deps.db
                .select({ hash: mediaFiles.hash })
                .from(mediaFiles)
                .where(eq(mediaFiles.hash, hash))
                .get()
            ) {
              await rm(storePathFor(deps.dir, hash), { force: true });
            }
            throw error;
          }
        });
        return { ok: true };
      } finally {
        // Every refusal and every error: a placed file is no longer here.
        await rm(tempPath, { force: true });
      }
    },

    fileResult: async ({ ownerId, path, sha256 }) => {
      const tempPath = join(tempDir, `${randomUUID()}.part`);
      try {
        if (!(await hasRoom())) {
          logEvent("WARNING", `media not filed ${sha256}`, {
            ownerId,
            outcome: "below-floor",
          });
          return "below-floor";
        }
        const head = await Bun.file(path).slice(0, MEDIA_SNIFF_BYTES).bytes();
        const mediaType = sniffMediaMime(head);
        if (mediaType === undefined) {
          logEvent("WARNING", `media not filed ${sha256}`, {
            ownerId,
            outcome: "unsupported-type",
          });
          return "unsupported-type";
        }
        const outcome = await lock.run(sha256, async () => {
          let placed: "stored" | "already-stored" = "already-stored";
          if ((await readStored(sha256)) === undefined) {
            // A second name for the job's file: no bytes are copied, and the
            // store's name keeps them after the job's cleanup removes its own.
            // Linked into tmp/ and renamed over the place, never linked onto
            // it, so a file left there by a crash is replaced, not EEXIST.
            await link(path, tempPath);
            await place(tempPath, sha256);
            placed = "stored";
          }
          const { size } = await stat(path);
          record(
            { hash: sha256, byteLength: size, mediaType },
            { personId: ownerId, source: "generation" }
          );
          return placed;
        });
        logEvent("INFO", `media filed ${sha256}`, { ownerId, outcome });
        return outcome;
      } catch (cause) {
        logEvent("ERROR", `media filing failed ${sha256}`, {
          ownerId,
          error: getErrorMessage(cause),
        });
        return "failed";
      } finally {
        await rm(tempPath, { force: true }).catch(() => undefined);
      }
    },

    heldBy: async (personId) =>
      deps.db
        .select({ hash: mediaHolders.hash })
        .from(mediaHolders)
        .where(eq(mediaHolders.personId, personId))
        .orderBy(asc(mediaHolders.hash))
        .all()
        .map((row) => row.hash),

    release: async (personId, hashes, canRelease) => {
      let released = 0;
      let deleted = 0;
      for (const hash of new Set(hashes)) {
        await lock.run(hash, async () => {
          const holderIds = deps.db
            .select({ personId: mediaHolders.personId })
            .from(mediaHolders)
            .where(eq(mediaHolders.hash, hash))
            .all()
            .map((row) => row.personId);
          if (!holderIds.includes(personId) || canRelease?.(hash) === false) {
            return;
          }
          const pin = deps.db
            .select({ hash: generationAssets.hash })
            .from(generationAssets)
            .where(
              and(
                eq(generationAssets.personId, personId),
                eq(generationAssets.hash, hash)
              )
            )
            .limit(1)
            .get();
          if (pin !== undefined) {
            return;
          }
          if (holderIds.length === 1) {
            // The last holder: the file goes before its rows, so a stop
            // between the two leaves rows for a missing file, which reads
            // as missing and the next release finishes, never a file no row
            // names. The store's own name only: a job's file is another name.
            await rm(storePathFor(deps.dir, hash), { force: true });
          }
          const dropped = dropRows(personId, hash);
          if (dropped.released) {
            released += 1;
          }
          if (dropped.unheld) {
            deleted += 1;
          }
        });
      }
      return { released, deleted };
    },
  };
}
