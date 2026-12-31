import { rm } from "node:fs/promises";
import {
  type GenerationAudioTakeMedia,
  type GenerationAudioTakeSet,
  type GenerationAudioTakeSlot,
  isGenerationAudioTakeSet,
} from "@splayflo/sync";
import {
  MAX_SUNO_AUDIO_TAKES,
  type SunoAudioTake,
  type SunoAudioTakes,
} from "@/core/llm/video/sunoAudioTakes";
import { materializeArtifact } from "@/domains/muse/artifacts/materializeArtifact";
import {
  recoverSunoRawStage,
  sunoAudioStage,
} from "@/domains/muse/artifacts/sunoAudioStage";
import { MAX_GENERATED_MEDIA_BYTES } from "@/domains/muse/constants";
import { hashFile } from "@/domains/muse/media/hashFile";
import {
  MATERIALIZATION_BACKOFF_MS,
  MATERIALIZATION_DEADLINE_MS,
  OPENROUTER_MATERIALIZATION_ATTEMPTS,
  UPSTREAM_STATUS_TIMEOUT_MS,
} from "@/domains/muse/store/constants";
import { parseDispatchContract } from "@/domains/muse/store/parseDispatchContract";
import type { VideoJobRow } from "@/domains/muse/store/types";
import type { GenerationAdmissionDeps } from "./acceptGenerationBatch";
import { isPairedGenerationMedia } from "./isPairedGenerationMedia";
import { measureTimedMedia } from "./measureTimedMedia";
import { withGenerationInputPins } from "./readGenerationInputs";
import {
  isSunoGenerationOutput,
  MAX_SUNO_AUDIO_BYTES,
  SUNO_AUDIO_RETRIEVAL_MS,
  sunoAudioCanRetrieve,
} from "./sunoRunAudio";
import type { SunoRawAudioStage, SunoRunAudio } from "./types";

type Deps = Pick<
  GenerationAdmissionDeps,
  "media" | "now" | "store" | "sync"
> & {
  mediaDir: string;
  onStage?: (
    phase: "checkpointed" | "downloaded" | "retained",
    runId: string,
    position: number,
    signal: AbortSignal
  ) => Promise<void>;
};

function frozenSlot(take: SunoAudioTake): GenerationAudioTakeSlot {
  const { position, title, trackId } = take;
  if (take.status === "missing-id" || take.status === "conflicting-id") {
    return {
      position,
      title,
      trackId,
      status: "invalid",
      diagnostic: take.status,
    };
  }
  if (take.status === "unavailable") {
    return {
      position,
      title,
      trackId,
      status: take.reason === "untrusted-final-url" ? "invalid" : "unavailable",
      diagnostic: take.reason ?? "missing-final-url",
    };
  }
  return { position, title, trackId, status: "pending" };
}

function readyMedia(
  slot: GenerationAudioTakeSlot,
  media: GenerationAudioTakeMedia
): GenerationAudioTakeSlot {
  return {
    position: slot.position,
    title: slot.title,
    trackId: slot.trackId,
    status: "ready",
    media,
  };
}

/** One bounded watcher turn. All writes are fenced by the accepted task ID. */
export async function collectSunoAudio(
  deps: Deps,
  row: VideoJobRow,
  port: SunoAudioTakes | undefined,
  signal: AbortSignal
): Promise<number | "done"> {
  const { store, now, sync, media } = deps;
  const owner = store.mediaOwner(sync.world, row.id);
  const run = owner && store.getRun(owner, row.id);
  const taskId = row.upstreamJobId;
  const dispatch = parseDispatchContract(row.dispatchContract);
  if (
    !(
      owner &&
      run &&
      taskId &&
      isPairedGenerationMedia(run, row) &&
      isSunoGenerationOutput(run.outputDecoder) &&
      isSunoGenerationOutput(dispatch?.output)
    ) ||
    run.noticeDismissedAt !== null ||
    row.status !== "ready"
  ) {
    return "done";
  }
  if (run.execution === "executing" || run.providerJobId === null) {
    return 100;
  }
  if (run.execution !== "succeeded" || run.providerJobId !== taskId) {
    return "done";
  }
  const endpointId = dispatch?.endpointId;
  let previous = run.sunoAudio;
  let audio: SunoRunAudio = previous ?? {
    taskId,
    deadlineAt: (run.finishedAt ?? now()) + SUNO_AUDIO_RETRIEVAL_MS,
    attempts: 0,
    nextAttemptAt: null,
    downloadedBytes: 0,
    settled: false,
    takeSet: null,
  };
  if (audio.taskId !== taskId || audio.settled) {
    return "done";
  }
  const due = audio.nextAttemptAt;
  if (due !== null && due > now()) {
    return due - now();
  }
  const live = () =>
    !signal.aborted && store.getRun(owner, row.id)?.noticeDismissedAt === null;
  const save = (next: SunoRunAudio, pin?: GenerationAudioTakeMedia) => {
    if (
      signal.aborted ||
      !store.updateSunoAudio(
        owner,
        row.id,
        previous,
        next,
        pin && { hash: pin.assetId, role: "auxiliary" }
      )
    ) {
      return false;
    }
    previous = next;
    audio = next;
    return true;
  };
  const retain = async (position: number, stored: GenerationAudioTakeMedia) => {
    const takeSet = audio.takeSet;
    const slot = takeSet?.slots.find(
      (candidate) => candidate.position === position
    );
    if (!(takeSet && slot) || slot.status === "ready") {
      return false;
    }
    const checked = await withGenerationInputPins(
      media,
      owner.personId,
      [{ hash: stored.assetId, role: "auxiliary" }],
      (files) => {
        const file = files.get(stored.assetId);
        if (
          file?.mediaType !== stored.mime ||
          file.byteLength !== stored.size
        ) {
          return false;
        }
        const staged = { ...audio.staged };
        delete staged[position];
        return save(
          {
            ...audio,
            staged,
            takeSet: {
              ...takeSet,
              slots: takeSet.slots.map((item) =>
                item.position === position ? readyMedia(item, stored) : item
              ),
            },
          },
          stored
        );
      }
    );
    return checked.ok && checked.value;
  };
  const mark = (
    slot: GenerationAudioTakeSlot,
    status: "invalid" | "unavailable",
    diagnostic: string
  ) => {
    const takeSet = audio.takeSet;
    return (
      takeSet !== null &&
      save({
        ...audio,
        takeSet: {
          ...takeSet,
          slots: takeSet.slots.map((item) =>
            item.position === slot.position
              ? {
                  position: slot.position,
                  trackId: slot.trackId,
                  title: slot.title,
                  status,
                  diagnostic,
                }
              : item
          ),
        },
      })
    );
  };
  const finish = (diagnostic?: string): "done" => {
    const ready =
      audio.takeSet?.slots.filter((slot) => slot.status === "ready").length ??
      0;
    const hasMissing = audio.takeSet?.slots.some(
      (slot) => slot.status !== "ready"
    );
    const { diagnostic: _previousDiagnostic, ...rest } = audio;
    const problem =
      diagnostic ??
      (audio.diagnostic === "suno_take_identity_conflict"
        ? audio.diagnostic
        : undefined) ??
      (ready === 0
        ? "suno_result_unavailable"
        : hasMissing
          ? "suno_partial_result"
          : undefined);
    save({
      ...rest,
      takeSet: audio.takeSet && {
        ...audio.takeSet,
        slots: audio.takeSet.slots.map((slot) =>
          slot.status === "pending"
            ? {
                ...slot,
                status: "unavailable",
                diagnostic: problem ?? "suno_take_unavailable",
              }
            : slot
        ),
      },
      settled: true,
      nextAttemptAt: null,
      ...(problem ? { diagnostic: problem } : {}),
      ...(run.deliveryReceipt?.status === "delivered"
        ? { attachmentPending: true }
        : {}),
    });
    return "done";
  };

  const fileStage = async (
    position: number,
    stored: GenerationAudioTakeMedia,
    path: string
  ) => {
    const filed = await media.fileResult({
      ownerId: owner.personId,
      path,
      sha256: stored.assetId,
    });
    if (
      (filed === "stored" || filed === "already-stored") &&
      (await retain(position, stored))
    ) {
      await deps.onStage?.("retained", row.id, position, signal);
      await rm(path, { force: true });
      return true;
    }
    return false;
  };
  const withoutRawStage = (position: number) => {
    const next = { ...audio.rawStaged };
    delete next[position];
    return next;
  };
  const promoteRaw = async (
    slot: GenerationAudioTakeSlot,
    raw: SunoRawAudioStage,
    path: string
  ) => {
    await deps.onStage?.("downloaded", row.id, slot.position, signal);
    if (!live()) {
      return;
    }
    const measured = await measureTimedMedia({
      kind: "audio",
      file: Bun.file(path),
      name: `Take ${slot.position}`,
      expectedHash: raw.sha256,
      requireAudioFrames: true,
    });
    if (!live()) {
      return;
    }
    if (!measured.ok || measured.media.kind !== "audio") {
      const retryable = !measured.ok && measured.retryable;
      if (
        !retryable &&
        save({ ...audio, rawStaged: withoutRawStage(slot.position) })
      ) {
        await rm(path, { force: true });
      }
      mark(slot, retryable ? "unavailable" : "invalid", "suno_take_invalid");
      return;
    }
    const stored = {
      ...measured.media,
      name: `Take ${slot.position}.${measured.media.mime === "audio/mpeg" ? "mp3" : "wav"}`,
    };
    const priorStage = audio.staged?.[slot.position];
    if (priorStage && priorStage.assetId !== stored.assetId) {
      if (save({ ...audio, rawStaged: withoutRawStage(slot.position) })) {
        await rm(path, { force: true });
      }
      mark(slot, "invalid", "suno_take_content_conflict");
      return;
    }
    if (
      !save({
        ...audio,
        rawStaged: withoutRawStage(slot.position),
        staged: { ...audio.staged, [slot.position]: stored },
      })
    ) {
      return;
    }
    if (!(await fileStage(slot.position, stored, path))) {
      mark(slot, "unavailable", "suno_take_filing_blocked");
    }
  };

  const availableStages = new Set<number>();
  for (const [key, stored] of Object.entries(audio.staged ?? {})) {
    const position = Number(key);
    if (
      !Number.isInteger(position) ||
      position < 1 ||
      position > MAX_SUNO_AUDIO_TAKES
    ) {
      continue;
    }
    const { path } = sunoAudioStage(deps.mediaDir, row.id, position);
    if (await retain(position, stored)) {
      await rm(path, { force: true });
      continue;
    }
    if (!live()) {
      return "done";
    }
    if ((await hashFile(path).catch(() => undefined)) !== stored.assetId) {
      continue;
    }
    availableStages.add(position);
    await fileStage(position, stored, path);
  }
  for (const [key, raw] of Object.entries(audio.rawStaged ?? {})) {
    const position = Number(key);
    if (
      !Number.isInteger(position) ||
      position < 1 ||
      position > MAX_SUNO_AUDIO_TAKES
    ) {
      continue;
    }
    if (!live()) {
      return "done";
    }
    const slot = audio.takeSet?.slots.find(
      (candidate) => candidate.position === position
    );
    const stage = sunoAudioStage(deps.mediaDir, row.id, position);
    if (
      !slot ||
      slot.status === "ready" ||
      slot.status === "invalid" ||
      !raw.trackId ||
      raw.trackId !== slot.trackId ||
      !(await recoverSunoRawStage(stage, raw))
    ) {
      if (
        save({ ...audio, rawStaged: withoutRawStage(position) }) &&
        !audio.staged?.[position]
      ) {
        await rm(stage.path, { force: true });
        await rm(stage.partPath, { force: true });
      }
      continue;
    }
    availableStages.add(position);
    await promoteRaw(slot, raw, stage.path);
  }
  if (audio.takeSet?.slots.every(({ status }) => status === "ready")) {
    return finish();
  }
  if (!port) {
    return finish("suno_result_decoder_unavailable");
  }
  if (now() >= audio.deadlineAt) {
    return finish("suno_result_expired");
  }
  if (
    !sunoAudioCanRetrieve(audio, now()) ||
    audio.attempts >= OPENROUTER_MATERIALIZATION_ATTEMPTS
  ) {
    return finish(
      audio.downloadedBytes >= MAX_SUNO_AUDIO_BYTES
        ? "suno_audio_byte_limit"
        : undefined
    );
  }
  if (!save({ ...audio, attempts: audio.attempts + 1, nextAttemptAt: null })) {
    return "done";
  }

  let lookup: Awaited<ReturnType<SunoAudioTakes["list"]>>;
  try {
    lookup = await port.list(
      taskId,
      AbortSignal.any([
        signal,
        AbortSignal.timeout(UPSTREAM_STATUS_TIMEOUT_MS),
      ]),
      dispatch?.output,
      endpointId
    );
  } catch {
    lookup = {
      ok: false,
      code: "retryable",
      error: "Suno audio lookup interrupted",
    };
  }
  if (!live()) {
    return "done";
  }
  let diagnostic =
    audio.diagnostic === "suno_take_identity_conflict"
      ? audio.diagnostic
      : undefined;
  if (!lookup.ok) {
    if (
      !audio.takeSet &&
      lookup.issues?.length &&
      !save({
        ...audio,
        manifestIssues: lookup.issues.slice(0, MAX_SUNO_AUDIO_TAKES),
      })
    ) {
      return "done";
    }
    if (
      lookup.code === "failed" &&
      lookup.diagnostic === "suno_manifest_limit"
    ) {
      return finish(lookup.diagnostic);
    }
    if (
      lookup.code === "failed" &&
      lookup.diagnostic === "suno_untrusted_origin"
    ) {
      if (!audio.takeSet) {
        return finish(lookup.diagnostic);
      }
      diagnostic = lookup.diagnostic;
    }
  } else if (lookup.taskId === taskId && lookup.takes.length > 0) {
    if (lookup.takes.length > MAX_SUNO_AUDIO_TAKES) {
      return finish("suno_manifest_limit");
    }
    const takeSet: GenerationAudioTakeSet = audio.takeSet ?? {
      taskId,
      primaryTrackId: null,
      slots: lookup.takes.map(frozenSlot),
    };
    if (!isGenerationAudioTakeSet(takeSet)) {
      return finish("suno_manifest_invalid");
    }
    if (audio.takeSet === null) {
      const { manifestIssues: _issues, ...previousAudio } = audio;
      if (!save({ ...previousAudio, takeSet })) {
        return "done";
      }
    }
    for (const slot of takeSet.slots) {
      if (!live()) {
        return "done";
      }
      if (now() >= audio.deadlineAt) {
        return finish("suno_result_expired");
      }
      if (slot.status === "invalid" || availableStages.has(slot.position)) {
        continue;
      }
      const observed = lookup.takes.filter(
        (take) => take.trackId === slot.trackId
      );
      const candidate = observed[0];
      // The pinned title is for display. A later manifest can supply or revise
      // it while finalizing audio for the same provider track ID.
      if (observed.length > 1 || candidate?.status === "conflicting-id") {
        diagnostic = "suno_take_identity_conflict";
        if (slot.status !== "ready") {
          mark(slot, "invalid", "suno_take_identity_conflict");
        }
        continue;
      }
      if (slot.status === "ready") {
        continue;
      }
      if (
        candidate?.status === "unavailable" &&
        candidate.reason === "untrusted-final-url"
      ) {
        mark(slot, "invalid", "suno_untrusted_origin");
        continue;
      }
      if (candidate?.status !== "available") {
        mark(
          slot,
          "unavailable",
          candidate?.status === "unavailable"
            ? (candidate.reason ?? "missing-final-url")
            : "suno_take_unavailable"
        );
        continue;
      }
      if (audio.downloadedBytes >= MAX_SUNO_AUDIO_BYTES) {
        mark(slot, "invalid", "suno_audio_byte_limit");
        diagnostic = "suno_audio_byte_limit";
        continue;
      }
      const maxBytes = Math.min(
        MAX_GENERATED_MEDIA_BYTES,
        MAX_SUNO_AUDIO_BYTES - audio.downloadedBytes
      );
      const deadline = AbortSignal.any([
        signal,
        AbortSignal.timeout(MATERIALIZATION_DEADLINE_MS),
      ]);
      let charged = 0;
      const chargeBytes = (bytes: number) => {
        if (
          !Number.isSafeInteger(bytes) ||
          bytes < 0 ||
          audio.downloadedBytes + bytes > MAX_SUNO_AUDIO_BYTES ||
          charged + bytes > maxBytes
        ) {
          return false;
        }
        if (bytes === 0) {
          return true;
        }
        if (
          !save({ ...audio, downloadedBytes: audio.downloadedBytes + bytes })
        ) {
          return false;
        }
        charged += bytes;
        return true;
      };
      try {
        const downloaded = await port.download(
          candidate,
          deadline,
          endpointId,
          maxBytes,
          chargeBytes
        );
        if (!downloaded.ok) {
          const code =
            downloaded.diagnostic ??
            (downloaded.code === "failed"
              ? "suno_take_invalid"
              : "suno_take_unavailable");
          mark(
            slot,
            downloaded.diagnostic || downloaded.code === "failed"
              ? "invalid"
              : "unavailable",
            code
          );
          continue;
        }
        if (!live()) {
          downloaded.stream.cancel().catch(() => undefined);
          return "done";
        }
        const location = sunoAudioStage(deps.mediaDir, row.id, slot.position);
        const stage = await materializeArtifact({
          mediaDir: location.dir,
          jobId: row.id,
          token: location.token,
          stream: downloaded.stream,
          mediaType: downloaded.mediaType,
          maxBytes,
          signal: deadline,
          async checkpoint(facts) {
            const checkpointed =
              chargeBytes(Math.max(0, facts.byteLength - charged)) &&
              save({
                ...audio,
                rawStaged: {
                  ...audio.rawStaged,
                  [slot.position]: { ...facts, trackId: candidate.trackId },
                },
              });
            if (checkpointed) {
              await deps.onStage?.(
                "checkpointed",
                row.id,
                slot.position,
                signal
              );
            }
            return checkpointed;
          },
        });
        if (!stage.ok) {
          mark(
            slot,
            stage.reason === "too_large" ? "invalid" : "unavailable",
            stage.reason === "too_large"
              ? "suno_take_too_large"
              : "suno_take_unavailable"
          );
          continue;
        }
        const raw = audio.rawStaged?.[slot.position];
        if (raw) {
          await promoteRaw(slot, raw, stage.artifactPath);
        }
      } catch {
        if (!live()) {
          return "done";
        }
        mark(slot, "unavailable", "suno_take_unavailable");
      }
    }
  }

  if (
    !sunoAudioCanRetrieve(audio, now()) ||
    audio.attempts >= OPENROUTER_MATERIALIZATION_ATTEMPTS
  ) {
    return finish(
      audio.downloadedBytes >= MAX_SUNO_AUDIO_BYTES
        ? "suno_audio_byte_limit"
        : diagnostic
    );
  }
  const delay = MATERIALIZATION_BACKOFF_MS[audio.attempts - 1] ?? 1000;
  return save({
    ...audio,
    nextAttemptAt: now() + delay,
    ...(diagnostic ? { diagnostic } : {}),
  })
    ? delay
    : "done";
}
