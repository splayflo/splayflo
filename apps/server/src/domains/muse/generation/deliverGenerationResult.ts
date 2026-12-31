import { isDeepStrictEqual } from "node:util";
import { parseModelRef } from "@splayflo/models";
import { MESHY_T25_MODEL } from "@splayflo/models/contracts/models/fal/meshyT25";
import {
  appendGenerationVersion,
  collectMediaReferences,
  type GenerationHistoryMedia,
  type GenerationHistoryMeta,
  type GenerationHistoryRecord,
  type GenerationMutation,
  hasMeaningfulGenerationOutput,
  isGenerationHistoryVersion,
} from "@splayflo/sync";
import {
  isAcceptedProvenance,
  isPortableGenerationDraft,
} from "@splayflo/wire";
import type { StoredMediaFile } from "@/domains/muse/media/types";
import { parseDispatchContract } from "@/domains/muse/store/parseDispatchContract";
import { readVideoJob } from "@/domains/muse/store/sql/readVideoJob";
import { isRecord } from "@/types/typeguards/isRecord";
import {
  type GenerationDispatchDeps,
  projectGenerationRun,
} from "./dispatchGenerationRun";
import { fileGenerationArtifact } from "./fileGenerationArtifact";
import { finalizeGenerationBatch } from "./finalizeGenerationBatch";
import { isPairedGenerationMedia } from "./isPairedGenerationMedia";
import type { PrepareGenerationResultDeps } from "./prepareGenerationResult";
import { targetOfBatch } from "./readGenerationBatchView";
import { withGenerationInputPins } from "./readGenerationInputs";
import { readGenerationTarget } from "./readGenerationTarget";
import { readStagedGenerationMedia } from "./readStagedGenerationMedia";
import { readSunoHistoryTarget } from "./readSunoHistoryTarget";
import { fileSegmentCutout } from "./segmentImage/fileSegmentCutout";
import { isRetiredSunoResult, isSunoGenerationOutput } from "./sunoRunAudio";
import type {
  GenerationMediaResult,
  GenerationOwner,
  SunoRunAudio,
} from "./types";

type Deps = Pick<
  GenerationDispatchDeps,
  "store" | "sync" | "project" | "now" | "announce"
> &
  Pick<PrepareGenerationResultDeps, "retainCandidates"> & {
    announceJob?: (runId: string) => void;
  };

type Run = ReturnType<Deps["store"]["getRun"]>;
type StagedMedia = NonNullable<ReturnType<typeof readStagedGenerationMedia>>;
type MediaCheck = { source: GenerationMediaResult } & (
  | ({
      ok: true;
      audio: SunoRunAudio["takeSet"] | undefined;
    } & Pick<StagedMedia, "descriptor" | "maskCandidates" | "segmentCutout">)
  | {
      ok: false;
      diagnostic:
        | "result_descriptor_unreadable"
        | "result_unreadable"
        | "below_floor";
    }
);

function canDeliver(run: Run, retry: boolean): run is NonNullable<Run> {
  return (
    !!run &&
    !isRetiredSunoResult(run) &&
    run.execution === "succeeded" &&
    run.output === "ready" &&
    run.deliveryReceipt === null &&
    run.noticeDismissedAt === null &&
    (run.delivery === "pending" || (retry && run.delivery === "blocked"))
  );
}

/** Keep every required byte readable under the media locks until sync commits. */
export async function deliverGenerationResult(
  deps: Deps & Pick<GenerationDispatchDeps, "media" | "sqlite">,
  owner: GenerationOwner,
  runId: string,
  { retry = false }: { retry?: boolean } = {}
): Promise<boolean> {
  if (owner.world !== deps.sync.world) {
    return false;
  }
  const run = deps.store.getRun(owner, runId);
  if (
    run?.sunoAudio?.attachmentPending &&
    isSunoGenerationOutput(run.outputDecoder) &&
    run.deliveryReceipt?.status === "delivered"
  ) {
    return await deliverRecoveredSunoAudio(deps, owner, runId, run.sunoAudio);
  }
  if (!canDeliver(run, retry) || run.sunoAudio?.settled === false) {
    return false;
  }
  const source = run.result;
  const commit = (mediaCheck?: MediaCheck) =>
    commitGenerationResult(deps, owner, runId, retry, mediaCheck);
  if (source?.kind !== "media") {
    return commit();
  }
  const segmentImage = run.recipe?.segmentImage === true;
  const staged = readStagedGenerationMedia(
    source,
    run.kind,
    run.outputDecoder,
    segmentImage
  );
  if (!staged) {
    return commit({
      source,
      ok: false,
      diagnostic: "result_descriptor_unreadable",
    });
  }
  const { descriptor, pins, maskCandidates, segmentCutout } = staged;
  const audio = run.sunoAudio?.takeSet;
  const readyAudio =
    audio?.slots.flatMap((slot) =>
      slot.status === "ready" ? [slot.media] : []
    ) ?? [];
  for (const take of readyAudio) {
    pins.push({ hash: take.assetId, role: "auxiliary" });
  }
  const matchesPrimary = (files: ReadonlyMap<string, StoredMediaFile>) => {
    const output = files.get(source.hash);
    return (
      output?.byteLength === descriptor.size &&
      output.mediaType === descriptor.mime &&
      readyAudio.every((take) => {
        const file = files.get(take.assetId);
        return file?.byteLength === take.size && file.mediaType === take.mime;
      })
    );
  };
  const matchesCutout = (files: ReadonlyMap<string, StoredMediaFile>) => {
    if (!segmentCutout) {
      return true;
    }
    const file = files.get(segmentCutout.assetId);
    return (
      file?.byteLength === segmentCutout.size &&
      file.mediaType === segmentCutout.mime
    );
  };
  const verifyAndCommit = () =>
    withGenerationInputPins(deps.media, owner.personId, pins, (files) =>
      matchesPrimary(files) && matchesCutout(files)
        ? commit({
            source,
            ok: true,
            descriptor,
            maskCandidates,
            segmentCutout,
            audio,
          })
        : null
    );
  const first = await verifyAndCommit();
  if (first.ok && first.value !== null) {
    return first.value;
  }
  const job = readVideoJob(deps.sqlite, runId);
  const paired = job && isPairedGenerationMedia(run, job) ? job : null;
  const expected = source.candidates;
  const primary = expected?.items.length
    ? await withGenerationInputPins(
        deps.media,
        owner.personId,
        [{ hash: source.hash, role: "output" }],
        matchesPrimary
      )
    : null;
  if (!(primary?.ok && primary.value) && (!job || paired)) {
    const filed = await fileGenerationArtifact(
      deps.media,
      owner.personId,
      source,
      job
    );
    if (filed === "stored" || filed === "already-stored") {
      const checked = await verifyAndCommit();
      if (checked.ok && checked.value !== null) {
        return checked.value;
      }
    } else if (filed === "below-floor") {
      return commit({ source, ok: false, diagnostic: "below_floor" });
    }
  }
  if (
    paired?.status === "ready" &&
    !(segmentImage && primary?.ok && primary.value) &&
    expected?.items.length &&
    deps.retainCandidates &&
    isDeepStrictEqual(
      parseDispatchContract(paired.dispatchContract)?.output,
      run.outputDecoder
    ) &&
    canDeliver(deps.store.getRun(owner, runId), retry)
  ) {
    const repaired = await deps
      .retainCandidates(
        paired,
        async (hash) => {
          const pin = pins.find(
            (candidate) =>
              candidate.role === (segmentImage ? "output" : "auxiliary") &&
              candidate.hash === hash
          );
          return (
            pin !== undefined &&
            (
              await withGenerationInputPins(
                deps.media,
                owner.personId,
                [pin],
                () => true
              )
            ).ok
          );
        },
        expected,
        segmentImage ? source.hash : undefined
      )
      .catch(() => null);
    if (repaired?.ok && isDeepStrictEqual(repaired.candidates, expected)) {
      const checked = await verifyAndCommit();
      if (checked.ok && checked.value !== null) {
        return checked.value;
      }
    }
  }
  if (segmentCutout && canDeliver(deps.store.getRun(owner, runId), retry)) {
    const repaired = await fileSegmentCutout({
      media: deps.media,
      personId: owner.personId,
      recipe: run.recipe,
      maskHash: source.hash,
      expected: segmentCutout,
    });
    if (repaired.ok) {
      const checked = await verifyAndCommit();
      if (checked.ok && checked.value !== null) {
        return checked.value;
      }
    }
  }
  return commit({ source, ok: false, diagnostic: "result_unreadable" });
}

/** The version and receipt share the sync commit. File I/O stays outside it. */
function commitGenerationResult(
  deps: Deps,
  owner: GenerationOwner,
  runId: string,
  retry: boolean,
  mediaCheck?: MediaCheck
): boolean {
  const { store, sync } = deps;
  const { value, events } = sync.core.mutateGeneration(
    owner.personId,
    (mutation) => {
      const run = store.getRun(owner, runId);
      if (!canDeliver(run, retry) || run.sunoAudio?.settled === false) {
        return false;
      }
      const batch = store.getBatch(owner, run.batchId);
      const target = batch && targetOfBatch(batch);
      if (!(batch && target) || batch.status !== "accepted") {
        return false;
      }
      const now = deps.now();
      const finish = (changed: boolean) => {
        if (changed) {
          finalizeGenerationBatch(store, mutation, owner, run.batchId, now);
          projectGenerationRun(deps, owner, target, mutation);
        }
        return changed;
      };
      const source = run.result;
      const finishedAt = run.finishedAt;
      if (
        !source ||
        finishedAt === null ||
        (source.kind === "text") !== (target.kind === "text")
      ) {
        return finish(
          store.blockDelivery(
            owner,
            runId,
            "blocked",
            "result_descriptor_unreadable"
          )
        );
      }
      if (
        source.kind === "text" &&
        batch.stopRequestedAt !== null &&
        finishedAt > batch.stopRequestedAt
      ) {
        return finish(
          store.recordDelivery(owner, runId, { status: "discarded" })
        );
      }
      if (source.kind === "text" && !hasMeaningfulGenerationOutput(source)) {
        if (!store.recordDelivery(owner, runId, { status: "empty" })) {
          throw new Error("Generation could not record the empty result");
        }
        return finish(true);
      }
      const sunoHistory = run.sunoAudio ? mutation.readHistory(target) : null;
      if (sunoHistory?.kind === "unreadable") {
        return finish(
          store.blockDelivery(owner, runId, "blocked", "history_unreadable")
        );
      }
      const bound = readGenerationTarget(mutation, target);
      if (
        !bound.ok ||
        (run.recipe?.segmentImage === true &&
          bound.node.type !== "segmentImage")
      ) {
        return finish(
          store.blockDelivery(owner, runId, "target_gone", "target_gone")
        );
      }
      const read = sunoHistory ?? mutation.readHistory(target);
      if (read.kind !== "present" && read.kind !== "absent") {
        return finish(
          store.blockDelivery(owner, runId, "blocked", "history_unreadable")
        );
      }
      if (
        source.kind === "media" &&
        !(mediaCheck && isDeepStrictEqual(source, mediaCheck.source))
      ) {
        return false;
      }
      if (
        mediaCheck?.ok &&
        !isDeepStrictEqual(mediaCheck.audio, run.sunoAudio?.takeSet)
      ) {
        return false;
      }
      if (source.kind === "text" && mediaCheck) {
        return false;
      }
      if (mediaCheck && !mediaCheck.ok) {
        return finish(
          store.blockDelivery(owner, runId, "blocked", mediaCheck.diagnostic)
        );
      }
      const versions = read.kind === "present" ? read.record.versions : [];
      if (
        !(
          versions.every(isGenerationHistoryVersion) &&
          versions.every(({ gen }) => isPortableGenerationDraft(gen))
        )
      ) {
        return finish(
          store.blockDelivery(owner, runId, "blocked", "history_unreadable")
        );
      }
      const usesChildStart = target.kind === "image" || target.kind === "text";
      const startedAt = Math.min(
        (usesChildStart ? run.dispatchedAt : null) ??
          batch.startedAt ??
          finishedAt,
        finishedAt
      );
      const existing = versions.find(({ id }) => id === runId);
      const maskCandidates = mediaCheck?.maskCandidates;
      const segmentCutout = mediaCheck?.segmentCutout;
      if (existing) {
        if (run.sunoAudio) {
          // A protected Suno version and its receipt are written together.
          // An already present version without that receipt belongs to History.
          return finish(
            store.blockDelivery(
              owner,
              runId,
              "blocked",
              "history_result_conflict"
            )
          );
        }
        const existingGen: unknown = existing.gen;
        const existingMedia: unknown = existing.media;
        const verified = mediaCheck?.descriptor;
        if (
          !isRecord(existingGen) ||
          existingGen.modality !== target.kind ||
          (segmentCutout &&
            !isDeepStrictEqual(existingGen.segmentCutout, segmentCutout)) ||
          !hasMeaningfulGenerationOutput(existing) ||
          (source.kind === "media"
            ? !(verified && isRecord(existingMedia)) ||
              (existingMedia.kind === undefined
                ? "image"
                : existingMedia.kind) !== verified.kind ||
              existingMedia.assetId !== source.hash ||
              existingMedia.mime !== verified.mime ||
              existingMedia.size !== verified.size ||
              existingMedia.width !== verified.width ||
              existingMedia.height !== verified.height ||
              existingMedia.durationMs !== verified.durationMs
            : existingMedia !== undefined || existing.text !== source.text)
        ) {
          return finish(
            store.blockDelivery(
              owner,
              runId,
              "blocked",
              "history_result_conflict"
            )
          );
        }
        if (
          read.kind !== "present" ||
          mutation.writeHistory(target, read.record).kind !== "present"
        ) {
          return finish(
            store.blockDelivery(owner, runId, "blocked", "history_unreadable")
          );
        }
        if (source.kind === "media" && maskCandidates?.items.length) {
          const known = collectMediaReferences(existing);
          const missing = maskCandidates.items
            .map(({ assetId }) => assetId)
            .filter((assetId) => !known.has(assetId));
          if (
            missing.length > 0 &&
            !mutation.retainHistoryMedia(target, runId, source.hash, missing)
          ) {
            throw new Error("Generation could not retain adopted media");
          }
        }
        if (
          !store.recordDelivery(owner, runId, {
            status: "delivered",
            versionId: runId,
            number: existing.number,
          })
        ) {
          throw new Error(
            "Generation could not record the existing history version"
          );
        }
        mutation.touchCanvas(target, finishedAt);
        return finish(true);
      }
      const text = source.kind === "text" ? source.text : "";
      const gen = run.submission?.gen;
      if (
        !(isRecord(gen) && isPortableGenerationDraft(gen)) ||
        typeof gen.mock !== "boolean" ||
        typeof gen.operation !== "string" ||
        typeof gen.modelRef !== "string" ||
        gen.modality !== target.kind
      ) {
        return finish(
          store.blockDelivery(
            owner,
            runId,
            "blocked",
            "result_generation_unreadable"
          )
        );
      }
      const output = mediaCheck?.descriptor;
      const record: GenerationHistoryRecord<
        GenerationHistoryMedia,
        GenerationHistoryMeta
      > = {
        schemaVersion: 1,
        canvasId: target.canvasId,
        nodeId: target.nodeId,
        versions,
        selectedVersionId:
          read.kind === "present" ? read.record.selectedVersionId : null,
        nextVersionNumber:
          read.kind === "present" ? read.record.nextVersionNumber : 1,
        updatedAt: read.kind === "present" ? read.record.updatedAt : now,
      };
      // A late first result can establish the first usable selection on a
      // pristine node. Any prior History cursor or newer batch owns selection.
      const selectFirstRecovered =
        (gen.modelRef === MESHY_T25_MODEL ||
          run.sunoAudio !== null ||
          segmentCutout !== undefined ||
          output?.kind === "image") &&
        batch.finalizationReceipt?.outcome === "attention" &&
        batch.finalizationReceipt.cursorRunId === null &&
        batch.stopRequestedAt === null &&
        record.versions.length === 0 &&
        record.selectedVersionId === null &&
        record.nextVersionNumber === 1 &&
        (read.kind === "absent" ||
          (read.kind === "present" &&
            read.record.lastFinalizedGenerationCursor === undefined)) &&
        store.getActiveBatchId(owner, target) === null &&
        batch.acceptedAt !== null &&
        store
          .listTargetBatches(owner, target)
          .every(
            (other) =>
              other.batchId === batch.batchId ||
              (other.acceptedAt !== null &&
                batch.acceptedAt !== null &&
                other.acceptedAt < batch.acceptedAt)
          );
      const { accepted: _accepted, ...legacyAudioGen } = gen;
      const appended = appendGenerationVersion(
        record,
        {
          id: runId,
          text,
          startedAt,
          finishedAt,
          updatedAt: now,
          gen: {
            ...(run.sunoAudio ? legacyAudioGen : gen),
            mock: gen.mock,
            operation: gen.operation,
            ...(maskCandidates ? { maskCandidates } : {}),
            ...(segmentCutout ? { segmentCutout } : {}),
          },
          modelId: parseModelRef(gen.modelRef)?.modelId ?? gen.modelRef,
          batchId: run.batchId,
          launchIndex: run.launchIndex,
          ...(output ? { media: output } : {}),
        },
        { select: selectFirstRecovered, timeZone: batch.timeZone ?? "UTC" }
      );
      if (!appended.version) {
        throw new Error("Generation had no staged output to append");
      }
      const next = appended.record;
      if (!selectFirstRecovered && next.selectedVersionId === runId) {
        // Keep the selected oldest version until the batch can finalize.
        // A late result of a finalized batch never chooses a new cursor.
        const selected = record.versions.find(
          ({ id }) => id === record.selectedVersionId
        );
        if (selected) {
          next.versions = [...next.versions.slice(0, -1), selected];
          next.selectedVersionId = selected.id;
        } else {
          next.selectedVersionId = next.versions[1]?.id ?? null;
        }
      }
      const written = mutation.writeHistory(
        target,
        next,
        selectFirstRecovered
          ? { batchId: batch.batchId, number: appended.version.number }
          : undefined
      );
      if (written.kind !== "present") {
        return finish(
          store.blockDelivery(owner, runId, "blocked", "history_unreadable")
        );
      }
      const version = written.record.versions.find(({ id }) => id === runId);
      if (
        run.sunoAudio &&
        (!version ||
          source.kind !== "media" ||
          !retainSunoTakeSet(
            mutation,
            owner,
            target,
            run,
            version.number,
            false
          ))
      ) {
        throw new Error("Generation could not attach its Suno take set");
      }
      if (
        !(
          version &&
          store.recordDelivery(owner, runId, {
            status: "delivered",
            versionId: runId,
            number: version.number,
          })
        )
      ) {
        throw new Error("Generation could not record its history delivery");
      }
      mutation.touchCanvas(target, finishedAt);
      return finish(true);
    }
  );
  for (const event of events) {
    deps.announce(event);
  }
  if (value) {
    deps.announceJob?.(runId);
  }
  return value;
}

function retainSunoTakeSet(
  mutation: GenerationMutation,
  owner: GenerationOwner,
  target: NonNullable<ReturnType<typeof targetOfBatch>>,
  run: NonNullable<Run>,
  number: number,
  requireExisting: boolean
): boolean {
  const takeSet = run.sunoAudio?.takeSet;
  const provenance = run.acceptedProvenance;
  if (
    !(takeSet && isAcceptedProvenance(provenance)) ||
    run.result?.kind !== "media"
  ) {
    return false;
  }
  const { hash } = run.result;
  return mutation.retainHistoryAudioTakes(
    target,
    owner.world,
    {
      versionId: run.runId,
      number,
      primaryAssetId: hash,
      provenance,
      takeSet,
    },
    requireExisting
  );
}

async function deliverRecoveredSunoAudio(
  deps: Deps & Pick<GenerationDispatchDeps, "media">,
  owner: GenerationOwner,
  runId: string,
  audio: SunoRunAudio
) {
  const retained =
    audio.takeSet?.slots.flatMap((slot) =>
      slot.status === "ready" ? [slot.media] : []
    ) ?? [];
  const pins = retained.map(
    ({ assetId }) =>
      ({ hash: assetId, role: "auxiliary" }) satisfies {
        hash: string;
        role: "auxiliary";
      }
  );
  const commit = (mediaReadable: boolean) => {
    const { value, events } = deps.sync.core.mutateGeneration(
      owner.personId,
      (mutation) => {
        const run = deps.store.getRun(owner, runId);
        const receipt = run?.deliveryReceipt;
        if (
          !(run && isSunoGenerationOutput(run.outputDecoder)) ||
          receipt?.status !== "delivered" ||
          run.noticeDismissedAt !== null ||
          !audio.settled ||
          !isDeepStrictEqual(run.sunoAudio, audio)
        ) {
          return false;
        }
        const batch = deps.store.getBatch(owner, run.batchId);
        const target = batch ? targetOfBatch(batch) : null;
        const status = readSunoHistoryTarget(
          mutation,
          target,
          receipt.versionId
        );
        const {
          attachmentPending: _pending,
          attachmentBlocked: _blocked,
          targetGone: _gone,
          ...settled
        } = audio;
        let next: SunoRunAudio = settled;
        if (status === "gone" || status === "version_gone") {
          next = { ...settled, targetGone: true };
        } else if (!mediaReadable) {
          next = { ...settled, attachmentBlocked: "result_unreadable" };
        } else if (
          status !== "present" ||
          !target ||
          !retainSunoTakeSet(mutation, owner, target, run, receipt.number, true)
        ) {
          next = { ...settled, attachmentBlocked: "history_unreadable" };
        }
        if (!deps.store.updateSunoAudio(owner, runId, audio, next)) {
          throw new Error(
            "Generation could not record its Suno attachment outcome"
          );
        }
        if (target) {
          projectGenerationRun(deps, owner, target, mutation);
        }
        return true;
      }
    );
    for (const event of events) {
      deps.announce(event);
    }
    return value;
  };
  const outcome = await withGenerationInputPins(
    deps.media,
    owner.personId,
    pins,
    (files) =>
      commit(
        retained.every(({ assetId, mime, size }) => {
          const file = files.get(assetId);
          return file?.mediaType === mime && file.byteLength === size;
        })
      )
  );
  return outcome.ok ? outcome.value : commit(false);
}

/** Also settles batches whose last child produced no deliverable result. */
export function finishGenerationBatch(
  deps: Deps,
  owner: GenerationOwner,
  batchId: string
) {
  if (owner.world !== deps.sync.world) {
    return false;
  }
  const { value, events } = deps.sync.core.mutateGeneration(
    owner.personId,
    (mutation: GenerationMutation) => {
      const batch = deps.store.getBatch(owner, batchId);
      const target = batch && targetOfBatch(batch);
      if (
        !(
          target &&
          finalizeGenerationBatch(
            deps.store,
            mutation,
            owner,
            batchId,
            deps.now()
          )
        )
      ) {
        return false;
      }
      projectGenerationRun(deps, owner, target, mutation);
      return true;
    }
  );
  for (const event of events) {
    deps.announce(event);
  }
  return value;
}
