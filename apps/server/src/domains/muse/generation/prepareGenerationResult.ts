import { isDeepStrictEqual } from "node:util";
import { SAM_3D_OBJECTS_ENDPOINT } from "@splayflo/models/contracts/models/fal/sam3dObjects";
import type { GenerationMutation } from "@splayflo/sync";
import {
  MAX_STORED_MEDIA_BYTES,
  MODEL3D_NO_MATCH,
  SEGMENT_IMAGE_INVALID_RESULT,
  SEGMENT_IMAGE_NO_MATCH,
} from "@splayflo/wire";
import { FAL_SAM3D_NO_MASKS } from "@/core/llm/adapters/fal/constants";
import { meshyArtifactValidator } from "@/domains/muse/artifacts/meshyArtifactValidator";
import { hashFile } from "@/domains/muse/media/hashFile";
import type {
  MaskCandidatesOutcome,
  StoredMaskCandidates,
} from "@/domains/muse/service/maskCandidatesSchema";
import { parseDispatchContract } from "@/domains/muse/store/parseDispatchContract";
import { readVideoJob } from "@/domains/muse/store/sql/readVideoJob";
import type { VideoJobRow } from "@/domains/muse/store/types";
import { isRecord } from "@/types/typeguards/isRecord";
import {
  type GenerationDispatchDeps,
  projectGenerationRun,
} from "./dispatchGenerationRun";
import { fileGenerationArtifact } from "./fileGenerationArtifact";
import { isPairedGenerationMedia } from "./isPairedGenerationMedia";
import { measureGenerationMedia } from "./measureGenerationMedia";
import { targetOfBatch } from "./readGenerationBatchView";
import { withGenerationInputPins } from "./readGenerationInputs";
import { recordPublishedGenerationArtifact } from "./recordPublishedGenerationArtifact";
import { fileSegmentCutout } from "./segmentImage/fileSegmentCutout";
import { isRetiredSunoResult, isSunoGenerationOutput } from "./sunoRunAudio";
import type { GenerationOwner } from "./types";

export type PrepareGenerationResultDeps = Pick<
  GenerationDispatchDeps,
  "sqlite" | "store" | "sync" | "project" | "media" | "announce"
> & {
  retainCandidates?: (
    row: VideoJobRow,
    retain: (hash: string) => Promise<boolean>,
    expected?: StoredMaskCandidates,
    segmentPrimaryHash?: string
  ) => Promise<MaskCandidatesOutcome>;
};

/** File only the paired result and persist the measured descriptor before delivery. */
export async function prepareGenerationResult(
  deps: PrepareGenerationResultDeps,
  owner: GenerationOwner,
  runId: string,
  { retry = false }: { retry?: boolean } = {}
): Promise<boolean> {
  const { store, sqlite, sync, media } = deps;
  const run = store.getRun(owner, runId);
  if (
    owner.world !== sync.world ||
    !run ||
    isRetiredSunoResult(run) ||
    run.kind === null ||
    run.kind === "text" ||
    run.execution !== "succeeded" ||
    run.delivery !== "pending" ||
    run.deliveryReceipt !== null ||
    run.noticeDismissedAt !== null ||
    !(
      run.output === "pending" ||
      run.output === "storing" ||
      (run.kind === "model" &&
        run.output === "missing" &&
        run.diagnostic === "result_missing") ||
      (retry && (run.output === "blocked" || run.output === "missing"))
    )
  ) {
    return false;
  }
  const batch = store.getBatch(owner, run.batchId);
  const target = batch && targetOfBatch(batch);
  if (!target) {
    return false;
  }
  const commit = (update: (mutation: GenerationMutation) => boolean) => {
    const { value, events } = sync.core.mutateGeneration(
      owner.personId,
      (mutation) => {
        const changed = update(mutation);
        if (changed) {
          projectGenerationRun(deps, owner, target, mutation);
        }
        return changed;
      }
    );
    for (const event of events) {
      deps.announce(event);
    }
    return value;
  };
  if (isSunoGenerationOutput(run.outputDecoder)) {
    return commit(() => store.prepareSunoAudio(owner, runId));
  }
  const segmentImage = run.recipe?.segmentImage === true;
  const job = readVideoJob(sqlite, runId);
  const validate = job && meshyArtifactValidator(job);
  let result = run.result?.kind === "media" ? run.result : null;
  const setOutput = (
    outcome: Parameters<typeof store.updateMediaPreparation>[3]
  ) =>
    commit(() =>
      store.updateMediaPreparation(owner, runId, result?.hash ?? null, outcome)
    );
  const block = (diagnostic: string) =>
    setOutput({
      output: "blocked",
      diagnostic:
        validate &&
        ["filing_failed", "result_unreadable", "below_floor"].includes(
          diagnostic
        )
          ? "model3d_filing"
          : diagnostic,
    });
  const invalid = (diagnostic: string) =>
    setOutput({
      output: "invalid",
      diagnostic: validate
        ? "model3d_invalid_result"
        : segmentImage
          ? SEGMENT_IMAGE_INVALID_RESULT
          : diagnostic,
    });
  if (job && !isPairedGenerationMedia(run, job)) {
    return block("media_result_identity_mismatch");
  }
  if (!result) {
    if (job?.artifactStatus === "blocked") {
      return block("artifact_materialization_blocked");
    }
    if (!job || job.artifactStatus === "missing") {
      if (
        job?.provider === "fal" &&
        job.model === SAM_3D_OBJECTS_ENDPOINT &&
        (job.error === MODEL3D_NO_MATCH ||
          job.error?.includes(FAL_SAM3D_NO_MASKS))
      ) {
        return commit(() =>
          store.settleMediaNoMatch(owner, runId, MODEL3D_NO_MATCH)
        );
      }
      if (segmentImage && job?.error === SEGMENT_IMAGE_NO_MATCH) {
        return commit(() =>
          store.settleMediaNoMatch(owner, runId, SEGMENT_IMAGE_NO_MATCH)
        );
      }
      if (segmentImage && job?.error === SEGMENT_IMAGE_INVALID_RESULT) {
        return invalid(SEGMENT_IMAGE_INVALID_RESULT);
      }
      if (validate && job?.error === "model3d_invalid_result") {
        return invalid(job.error);
      }
      return setOutput({
        output: "missing",
        diagnostic:
          validate && job?.error === "model3d_expired_result"
            ? job.error
            : "result_missing",
      });
    }
    if (job.status !== "ready" || job.artifactStatus !== "ready") {
      return false;
    }
    // An artifact published before this seam was installed has no staged hash.
    const { artifactPath, byteLength } = job;
    if (
      !artifactPath ||
      byteLength === null ||
      byteLength > MAX_STORED_MEDIA_BYTES
    ) {
      return invalid("result_invalid");
    }
    const hash = await hashFile(artifactPath).catch(() => undefined);
    if (!hash) {
      return block("result_unreadable");
    }
    commit(() => {
      const current = readVideoJob(sqlite, runId);
      return (
        current !== null &&
        current.artifactPath === artifactPath &&
        current.materializerToken === job.materializerToken &&
        current.upstreamJobId === job.upstreamJobId &&
        recordPublishedGenerationArtifact(sqlite, current, hash)
      );
    });
    const staged = store.getRun(owner, runId)?.result;
    if (staged?.kind !== "media") {
      return false;
    }
    result = staged;
  }
  const { hash } = result;
  const pin = async (assetHash: string, role: "output" | "auxiliary") => {
    const pins = [{ hash: assetHash, role }];
    const retained = await withGenerationInputPins(
      media,
      owner.personId,
      pins,
      () => store.pinResultAssets(owner, runId, hash, pins)
    );
    return retained.ok && retained.value;
  };
  if (!(await pin(hash, "output"))) {
    const filed = await fileGenerationArtifact(
      media,
      owner.personId,
      result,
      job
    );
    switch (filed) {
      case "unreadable":
        return block("result_unreadable");
      case "below-floor":
        return block("below_floor");
      case "unsupported-type":
        return invalid("unsupported_type");
      case "failed":
        return block("filing_failed");
      default:
        if (!(await pin(hash, "output"))) {
          return block("result_unreadable");
        }
    }
  }
  const owned = await media.open(hash);
  if (!owned) {
    return block("result_unreadable");
  }
  const requirements = run.recipe?.requirements ?? run.submission?.requirements;
  const outputMime = isRecord(requirements)
    ? requirements.outputMime
    : undefined;
  if (outputMime !== undefined && typeof outputMime !== "string") {
    return invalid("result_mime_invalid");
  }
  if (validate) {
    try {
      if (!(await validate(owned.path))) {
        return invalid("model3d_invalid_result");
      }
    } catch {
      return block("model3d_filing");
    }
  }
  if (segmentImage) {
    if (owned.mediaType !== "image/png") {
      return invalid(SEGMENT_IMAGE_INVALID_RESULT);
    }
    if (
      !(
        job &&
        deps.retainCandidates &&
        isDeepStrictEqual(
          parseDispatchContract(job.dispatchContract)?.output,
          run.outputDecoder
        )
      )
    ) {
      return block("mask_candidates_unavailable");
    }
    const retained = await deps
      .retainCandidates(
        job,
        (candidate) =>
          candidate === hash
            ? pin(candidate, "output")
            : Promise.resolve(false),
        undefined,
        hash
      )
      .catch(() => null);
    if (!retained?.ok) {
      return retained?.code === "unsupported"
        ? invalid(SEGMENT_IMAGE_INVALID_RESULT)
        : block("mask_candidates_unavailable");
    }
    const [mask] = retained.candidates.items;
    if (
      retained.candidates.items.length !== 1 ||
      mask?.hash !== hash ||
      mask.index !== 0
    ) {
      return invalid(SEGMENT_IMAGE_INVALID_RESULT);
    }
    const cutout = await fileSegmentCutout({
      media,
      personId: owner.personId,
      recipe: run.recipe,
      maskHash: hash,
    });
    if (!cutout.ok) {
      return cutout.invalid
        ? invalid(SEGMENT_IMAGE_INVALID_RESULT)
        : block("filing_failed");
    }
    if (
      cutout.media.width !== mask.width ||
      cutout.media.height !== mask.height
    ) {
      return invalid(SEGMENT_IMAGE_INVALID_RESULT);
    }
    if (!(await pin(cutout.media.assetId, "auxiliary"))) {
      return block("filing_failed");
    }
    return setOutput({
      output: "ready",
      descriptor: {
        kind: "image",
        assetId: hash,
        mime: owned.mediaType,
        size: owned.byteLength,
        width: mask.width,
        height: mask.height,
        name: runId,
      },
      candidates: retained.candidates,
      segmentCutout: cutout.media,
    });
  }
  const measured = await measureGenerationMedia({
    kind: run.kind,
    file: Bun.file(owned.path),
    name: runId,
    expectedHash: hash,
    outputMime,
  });
  if (!measured.ok) {
    return measured.retryable ? block(measured.code) : invalid(measured.code);
  }
  if (
    measured.media.mime !== owned.mediaType ||
    measured.media.size !== owned.byteLength
  ) {
    return block("result_unreadable");
  }
  const decoder = run.outputDecoder?.decoder;
  if (!isRecord(decoder) || typeof decoder.id !== "string") {
    return block("result_decoder_unreadable");
  }
  if (decoder.id !== "mask-candidates") {
    return setOutput({ output: "ready", descriptor: measured.media });
  }
  if (
    !(
      job &&
      deps.retainCandidates &&
      isDeepStrictEqual(
        parseDispatchContract(job.dispatchContract)?.output,
        run.outputDecoder
      )
    )
  ) {
    return block("mask_candidates_unavailable");
  }
  const candidates = await deps
    .retainCandidates(job, (candidate) => pin(candidate, "auxiliary"))
    .catch(() => null);
  if (!candidates?.ok) {
    return candidates?.code === "unsupported"
      ? invalid("mask_candidates_invalid")
      : block("mask_candidates_unavailable");
  }
  for (const candidate of candidates.candidates.items) {
    if (!(await pin(candidate.hash, "auxiliary"))) {
      return block("mask_candidates_unavailable");
    }
  }
  return setOutput({
    output: "ready",
    descriptor: measured.media,
    candidates: candidates.candidates,
  });
}
