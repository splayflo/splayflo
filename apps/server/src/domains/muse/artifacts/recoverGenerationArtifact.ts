import type { Database } from "bun:sqlite";
import { rm } from "node:fs/promises";
import type { FileJobResult } from "@/domains/muse/media/types";
import { parseStoredWarnings } from "@/domains/muse/store/parseStoredWarnings";
import { casPublishArtifact } from "@/domains/muse/store/sql/casPublishArtifact";
import type { VideoJobRow } from "@/domains/muse/store/types";
import { isRecord } from "@/types/typeguards/isRecord";
import { meshyArtifactValidator } from "./meshyArtifactValidator";
import { artifactPathFor } from "./artifactPathFor";

/** A retained materializer claim names the only final file eligible for publication. */
export async function recoverGenerationArtifact(
  deps: {
    sqlite: Database;
    mediaDir: string;
    now: () => number;
    ttlMs: number;
    statFile: (path: string) => Promise<{ size: number }>;
    hashFile: (path: string) => Promise<string>;
    fileJobResult: FileJobResult;
    signal?: AbortSignal;
  },
  row: VideoJobRow
): Promise<"published" | "absent" | "lost"> {
  const token = row.materializerToken;
  if (row.artifactStatus !== "materializing" || token === null) {
    return "lost";
  }
  const path = artifactPathFor(deps.mediaDir, row.id, token, "media");
  let size: number;
  try {
    ({ size } = await deps.statFile(path));
  } catch (cause) {
    if (
      isRecord(cause) &&
      (cause.code === "ENOENT" || cause.code === "ENOTDIR")
    ) {
      return "absent";
    }
    throw cause;
  }
  const validate = meshyArtifactValidator(row);
  if (validate && !(await validate(path, deps.signal))) {
    await rm(path, { force: true });
    return "absent";
  }
  const sha256 = await deps.hashFile(path);
  if (
    deps.signal?.aborted ||
    !casPublishArtifact(deps.sqlite, {
      jobId: row.id,
      token,
      provider: row.provider,
      modality: row.modality,
      artifactPath: path,
      byteLength: size,
      mediaType:
        row.candidateMediaType ?? row.mediaType ?? "application/octet-stream",
      sha256,
      warnings: parseStoredWarnings(row.warnings),
      now: deps.now(),
      ttlMs: deps.ttlMs,
    })
  ) {
    return "lost";
  }
  await deps.fileJobResult({ jobId: row.id, path, sha256 });
  return "published";
}
