import type { Database } from "bun:sqlite";
import {
  type JobModality,
  MAX_STORED_MEDIA_BYTES,
  MODEL3D_NO_MATCH,
  SEGMENT_IMAGE_INVALID_RESULT,
  SEGMENT_IMAGE_NO_MATCH,
} from "@splayflo/wire";
import { isSynchronousJob } from "@/core/llm/isSynchronousJob";
import type { ProviderId } from "@/core/llm/provider";
import type { ImageWarning } from "@/core/llm/types";
import type { ProviderVideoStreamResult } from "@/core/llm/video/types";
import { artifactPathFor } from "../artifacts/artifactPathFor";
import type {
  MaterializeArtifactDeps,
  MaterializeArtifactResult,
} from "../artifacts/materializeArtifact";
import type { FileJobResult } from "../media/types";
import {
  MATERIALIZATION_BACKOFF_MS,
  MATERIALIZATION_DEADLINE_MS,
} from "../store/constants";
import { casClaimMaterializer } from "../store/sql/casClaimMaterializer";
import { casPublishArtifact } from "../store/sql/casPublishArtifact";
import { casReleaseMaterializer } from "../store/sql/casReleaseMaterializer";
import { isGenerationJobLinked } from "../store/sql/isGenerationJobLinked";

export type RunMaterializationDeps = {
  sqlite: Database;
  mediaDir: string;
  jobId: string;
  provider: ProviderId;
  modality: JobModality;
  maxAttempts: number;
  attemptsSoFar: number;
  now: () => number;
  ttlMs: number;
  /** A synchronous image handler's warnings, published with the bytes. */
  warnings?: readonly ImageWarning[];
  validate?: MaterializeArtifactDeps["validate"];
  openSource: (signal: AbortSignal) => Promise<ProviderVideoStreamResult>;
  materialize: (args: {
    token: string;
    stream: ReadableStream<Uint8Array>;
    mediaType: string;
    signal: AbortSignal;
    validate?: MaterializeArtifactDeps["validate"];
  }) => Promise<MaterializeArtifactResult>;
  removeFile: (path: string) => Promise<void>;
  /**
   * Files the published result in the media store. Awaited before this
   * returns, and every caller rings only after it returns, so the filing
   * comes before the save's ring.
   */
  fileJobResult: FileJobResult;
};

export type RunMaterializationResult =
  | {
      outcome: "published";
      path: string;
      byteLength: number;
      mediaType: string;
    }
  | { outcome: "lost_claim" }
  | { outcome: "retryable"; retryAfterMs: number }
  | { outcome: "missing"; reason: "gone" | "too_large" }
  /** The host refused the result for good; the job fails with `error`. */
  | { outcome: "failed"; error: string }
  | { outcome: "blocked" }
  | { outcome: "unknown" };

function backoffFor(attempt: number): number {
  return (
    MATERIALIZATION_BACKOFF_MS[attempt - 1] ??
    MATERIALIZATION_BACKOFF_MS.at(-1) ??
    60_000
  );
}

const activeMaterializers = new Set<string>();

export function isMaterializerActive(token: string): boolean {
  return activeMaterializers.has(token);
}

export async function runMaterialization(
  deps: RunMaterializationDeps
): Promise<RunMaterializationResult> {
  const token = crypto.randomUUID();
  const now = deps.now();
  const tempPath = artifactPathFor(deps.mediaDir, deps.jobId, token, "part");

  if (
    !casClaimMaterializer(deps.sqlite, {
      jobId: deps.jobId,
      token,
      tempPath,
      now,
      maxAttempts: deps.maxAttempts,
    })
  ) {
    return { outcome: "lost_claim" };
  }

  const attempt = deps.attemptsSoFar + 1;
  const exhausted = attempt >= deps.maxAttempts;
  const controller = new AbortController();
  const deadline = setTimeout(
    () => controller.abort(),
    MATERIALIZATION_DEADLINE_MS
  );

  const release = (
    to: "pending" | "missing" | "blocked",
    withBackoff: boolean,
    error?: string
  ): void => {
    casReleaseMaterializer(deps.sqlite, {
      jobId: deps.jobId,
      token,
      to,
      error,
      ...(withBackoff
        ? { nextMaterializationAt: deps.now() + backoffFor(attempt) }
        : {}),
      now: deps.now(),
    });
  };

  /**
   * A transient failure. A queued host's file is tried again after its
   * backoff, or blocked once the attempts are used up; a synchronous
   * handler's bytes were in memory, so its file is missing.
   */
  const releaseTransient = (): RunMaterializationResult => {
    if (isSynchronousJob(deps.provider, deps.modality)) {
      release("missing", false);
      return { outcome: "unknown" };
    }
    release(exhausted ? "blocked" : "pending", !exhausted);
    return exhausted
      ? { outcome: "blocked" }
      : { outcome: "retryable", retryAfterMs: backoffFor(attempt) };
  };

  let retainRenamedArtifact = false;
  activeMaterializers.add(token);
  try {
    const linked = isGenerationJobLinked(deps.sqlite, deps.jobId);
    const retainedWarnings =
      deps.warnings?.length && linked ? JSON.stringify(deps.warnings) : null;
    let source = await deps.openSource(controller.signal);
    let stored: MaterializeArtifactResult;
    let invalidCandidate = false;
    while (true) {
      if (!source.ok) {
        if (source.code === "missing" || source.code === "failed") {
          const diagnostic =
            source.error === SEGMENT_IMAGE_NO_MATCH ||
            source.error === SEGMENT_IMAGE_INVALID_RESULT ||
            source.error === MODEL3D_NO_MATCH
              ? source.error
              : undefined;
          release("missing", false, diagnostic);
          if (invalidCandidate) {
            return { outcome: "failed", error: "model3d_invalid_result" };
          }
          return source.code === "missing"
            ? { outcome: "missing", reason: "gone" }
            : { outcome: "failed", error: source.error };
        }
        if (source.code === "blocked") {
          release("blocked", false);
          return { outcome: "blocked" };
        }
        return releaseTransient();
      }
      deps.sqlite
        .prepare(
          `UPDATE video_jobs SET candidateMediaType = ?, updatedAt = ?,
                                 warnings = COALESCE(?, warnings)
           WHERE id = ? AND materializerToken = ?`
        )
        .run(source.mediaType, deps.now(), retainedWarnings, deps.jobId, token);
      if (
        deps.validate &&
        (source.contentLength ?? 0) > MAX_STORED_MEDIA_BYTES
      ) {
        await source.stream.cancel().catch(() => undefined);
        stored = {
          ok: false,
          reason: "too_large",
          error: "model3d_invalid_result",
        };
      } else {
        stored = await deps.materialize({
          token,
          stream: source.stream,
          mediaType: source.mediaType,
          signal: controller.signal,
          validate: deps.validate,
        });
      }
      if (stored.ok) {
        break;
      }
      if (stored.reason === "invalid" || stored.reason === "too_large") {
        if (source.nextCandidate && !controller.signal.aborted) {
          invalidCandidate = true;
          source = await source.nextCandidate();
          continue;
        }
        release("missing", false);
        return deps.validate
          ? { outcome: "failed", error: "model3d_invalid_result" }
          : { outcome: "missing", reason: "too_large" };
      }
      return releaseTransient();
    }

    retainRenamedArtifact = linked;
    const published = casPublishArtifact(deps.sqlite, {
      jobId: deps.jobId,
      token,
      provider: deps.provider,
      modality: deps.modality,
      artifactPath: stored.artifactPath,
      byteLength: stored.byteLength,
      mediaType: stored.mediaType,
      sha256: stored.sha256,
      warnings: deps.warnings,
      now: deps.now(),
      ttlMs: deps.ttlMs,
    });
    if (!published) {
      await deps.removeFile(stored.artifactPath).catch(() => undefined);
      return { outcome: "lost_claim" };
    }
    await deps.fileJobResult({
      jobId: deps.jobId,
      path: stored.artifactPath,
      sha256: stored.sha256,
    });
    return {
      outcome: "published",
      path: stored.artifactPath,
      byteLength: stored.byteLength,
      mediaType: stored.mediaType,
    };
  } catch (cause) {
    // Linked recovery can resume the exact renamed artifact. Legacy jobs
    // still release the claim and use the existing materialization backoff.
    if (!retainRenamedArtifact) {
      releaseTransient();
    }
    throw cause;
  } finally {
    clearTimeout(deadline);
    activeMaterializers.delete(token);
  }
}
