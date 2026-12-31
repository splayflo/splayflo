import type { GenerationKind } from "@splayflo/wire";
import type { VideoJobRow } from "@/domains/muse/store/types";
import { isRecord } from "@/types/typeguards/isRecord";
import type { GenerationRecord } from "./types";

type GenerationMediaEvidence = {
  runId: string;
  personId: string;
  kind: GenerationKind | null;
  recipe: GenerationRecord | null;
  submission?: GenerationRecord | null;
  dispatchedAt: number | null;
  providerJobId: string | null;
};

/** Observation evidence only. A known remote ID can survive lost dispatch timestamps. */
export function isPairedGenerationMedia(
  run: GenerationMediaEvidence,
  job: VideoJobRow
): boolean {
  const provider = run.recipe?.provider;
  const knownId = run.providerJobId;
  const legacy = run.recipe === null ? run.submission?.legacyJob : null;
  return (
    job.id === run.runId &&
    job.ownerId === run.personId &&
    job.modality === run.kind &&
    (provider === undefined || job.provider === provider) &&
    (knownId === null || job.upstreamJobId === knownId) &&
    ((job.dispatchedAt !== null && job.dispatchedAt === run.dispatchedAt) ||
      (knownId !== null &&
        knownId.length > 0 &&
        job.upstreamJobId === knownId) ||
      (isRecord(legacy) &&
        legacy.createdAt === job.createdAt &&
        legacy.provider === job.provider))
  );
}
