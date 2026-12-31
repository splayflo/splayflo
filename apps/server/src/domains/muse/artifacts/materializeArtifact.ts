import { mkdir, rename, rm, stat } from "node:fs/promises";
import { dirname } from "node:path";
import { fsyncPath } from "@/utils/fsyncPath";
import { artifactPathFor } from "./artifactPathFor";

export type MaterializeArtifactDeps = {
  mediaDir: string;
  jobId: string;
  token: string;
  stream: ReadableStream<Uint8Array>;
  mediaType: string;
  maxBytes: number;
  signal?: AbortSignal;
  validate?: (path: string, signal?: AbortSignal) => Promise<boolean>;
  /** Persist collection identity before the final-name completion marker becomes visible. */
  checkpoint?: (facts: {
    byteLength: number;
    sha256: string;
  }) => boolean | Promise<boolean>;
};

export type MaterializeArtifactResult =
  | {
      ok: true;
      artifactPath: string;
      byteLength: number;
      mediaType: string;
      /** The SHA-256 of the stored bytes, 64 lowercase hex: its media store hash. */
      sha256: string;
    }
  | {
      ok: false;
      reason: "transient" | "too_large" | "aborted" | "invalid";
      error: string;
    };

/**
 * Filesystem and SQLite cannot share a transaction, so this protocol is
 * recoverable rather than atomic: the durable **final file** is the completion
 * marker, and SQLite metadata written before the rename is never treated as
 * proof that bytes survived.
 */
export async function materializeArtifact(
  deps: MaterializeArtifactDeps
): Promise<MaterializeArtifactResult> {
  const tempPath = artifactPathFor(
    deps.mediaDir,
    deps.jobId,
    deps.token,
    "part"
  );
  const finalPath = artifactPathFor(
    deps.mediaDir,
    deps.jobId,
    deps.token,
    "media"
  );
  await mkdir(deps.mediaDir, { recursive: true });

  const writer = Bun.file(tempPath).writer();
  const reader = deps.stream.getReader();
  // Hashed as it streams in, so filing the result in the media store needs
  // no second read of the file.
  const hasher = new Bun.CryptoHasher("sha256");
  let total = 0;
  const abortRead = () => {
    reader.cancel().catch(() => undefined);
  };
  deps.signal?.addEventListener("abort", abortRead, { once: true });
  try {
    while (true) {
      if (deps.signal?.aborted === true) {
        throw new DOMException("aborted", "AbortError");
      }
      const next = await reader.read();
      if (next.done) {
        break;
      }
      total += next.value.byteLength;
      if (total > deps.maxBytes) {
        await reader.cancel().catch(() => undefined);
        await writer.end();
        await rm(tempPath, { force: true });
        return {
          ok: false,
          reason: "too_large",
          error: `The generated video exceeds ${deps.maxBytes} bytes`,
        };
      }
      hasher.update(next.value);
      writer.write(next.value);
    }
    deps.signal?.throwIfAborted();
    await writer.flush();
    await writer.end();
  } catch (cause) {
    await reader.cancel().catch(() => undefined);
    try {
      await writer.end();
    } catch {
      // ignore
    }
    await rm(tempPath, { force: true });
    const aborted =
      cause instanceof DOMException && cause.name === "AbortError";
    return {
      ok: false,
      reason: aborted ? "aborted" : "transient",
      error:
        cause instanceof Error
          ? cause.message
          : "The video could not be stored",
    };
  } finally {
    deps.signal?.removeEventListener("abort", abortRead);
    reader.releaseLock();
  }

  let checkpointed = false;
  try {
    if (deps.validate && !(await deps.validate(tempPath, deps.signal))) {
      await rm(tempPath, { force: true });
      return { ok: false, reason: "invalid", error: "model3d_invalid_result" };
    }
    deps.signal?.throwIfAborted();
    await fsyncPath(tempPath);
    deps.signal?.throwIfAborted();
    const sha256 = hasher.digest("hex");
    if (deps.checkpoint) {
      checkpointed = await deps.checkpoint({ byteLength: total, sha256 });
      if (!checkpointed) {
        await rm(tempPath, { force: true });
        return {
          ok: false,
          reason: "aborted",
          error: "Artifact collection closed",
        };
      }
      if (deps.signal?.aborted) {
        // The next owner can resume from this fsynced and checkpointed file.
        return {
          ok: false,
          reason: "aborted",
          error: "Artifact publication interrupted",
        };
      }
    }
    await rename(tempPath, finalPath);
    await fsyncPath(dirname(finalPath));
    const stats = await stat(finalPath);
    return {
      ok: true,
      artifactPath: finalPath,
      byteLength: stats.size,
      mediaType: deps.mediaType,
      sha256,
    };
  } catch (cause) {
    if (!checkpointed) {
      await rm(tempPath, { force: true });
    }
    return {
      ok: false,
      reason: "transient",
      error:
        cause instanceof Error
          ? cause.message
          : "The video could not be committed",
    };
  }
}
