import { hashFile } from "@/domains/muse/media/hashFile";
import type { FileOutcome, MediaStore } from "@/domains/muse/media/types";
import type { VideoJobRow } from "@/domains/muse/store/types";
import type { GenerationMediaResult } from "./types";

/** File only the artifact named by the durable result and, if present, its job. */
export async function fileGenerationArtifact(
  media: MediaStore,
  personId: string,
  { hash, artifact }: GenerationMediaResult,
  job: VideoJobRow | null
): Promise<FileOutcome | "unreadable"> {
  if (
    !artifact ||
    (job &&
      (job.artifactPath !== artifact.path ||
        job.materializerToken !== artifact.token ||
        job.byteLength !== artifact.byteLength)) ||
    (await hashFile(artifact.path).catch(() => undefined)) !== hash
  ) {
    return "unreadable";
  }
  try {
    return await media.fileResult({
      ownerId: personId,
      path: artifact.path,
      sha256: hash,
    });
  } catch {
    return "failed";
  }
}
