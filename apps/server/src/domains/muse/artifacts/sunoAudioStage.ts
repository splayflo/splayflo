import { lstat, readdir, rename, rm } from "node:fs/promises";
import { join } from "node:path";
import { isGenerationAudioTakeSet } from "@splayflo/sync";
import { MAX_SUNO_AUDIO_TAKES } from "@/core/llm/video/sunoAudioTakes";
import { MAX_GENERATED_MEDIA_BYTES } from "@/domains/muse/constants";
import type { SunoRawAudioStage } from "@/domains/muse/generation/types";
import { hashFile } from "@/domains/muse/media/hashFile";
import { isRecord } from "@/types/typeguards";
import { fsyncPath } from "@/utils/fsyncPath";
import { artifactPathFor } from "./artifactPathFor";

export function sunoAudioStage(
  mediaDir: string,
  runId: string,
  position: number
) {
  const dir = join(mediaDir, "suno-staging");
  const token = `take-${position}`;
  return {
    dir,
    token,
    path: artifactPathFor(dir, runId, token, "media"),
    partPath: artifactPathFor(dir, runId, token, "part"),
  };
}

export async function removeSunoAudioStages(mediaDir: string, runId: string) {
  for (let position = 1; position <= MAX_SUNO_AUDIO_TAKES; position++) {
    const { path, partPath } = sunoAudioStage(mediaDir, runId, position);
    await rm(path, { force: true });
    await rm(partPath, { force: true });
  }
}

async function matchesCheckpoint(
  path: string,
  raw: SunoRawAudioStage
): Promise<boolean> {
  const stat = await lstat(path).catch(() => undefined);
  return (
    !!stat?.isFile() &&
    stat.size === raw.byteLength &&
    stat.size > 0 &&
    stat.size <= MAX_GENERATED_MEDIA_BYTES &&
    (await hashFile(path).catch(() => undefined)) === raw.sha256
  );
}

/** Recover a complete raw file under the server's exclusive staging ownership. */
export async function recoverSunoRawStage(
  stage: ReturnType<typeof sunoAudioStage>,
  raw: SunoRawAudioStage
): Promise<boolean> {
  if (await matchesCheckpoint(stage.path, raw)) {
    await rm(stage.partPath, { force: true });
    return true;
  }
  if (!(await matchesCheckpoint(stage.partPath, raw))) {
    return false;
  }
  await rename(stage.partPath, stage.path);
  await fsyncPath(stage.dir);
  return true;
}

/** After exclusive boot ownership, clear artifacts from obsolete runs and interrupted writes. */
export async function sweepSunoAudioStages(
  mediaDir: string,
  sqlite: import("bun:sqlite").Database
) {
  const dir = join(mediaDir, "suno-staging");
  const files = await readdir(dir, { withFileTypes: true }).catch(
    (cause: unknown) => {
      if (
        cause instanceof Error &&
        "code" in cause &&
        cause.code === "ENOENT"
      ) {
        return [];
      }
      throw cause;
    }
  );
  const held = new Set<string>();
  const stages = sqlite
    .query<{ runId: string; position: unknown }, []>(`
    SELECT run.runId, stage.key AS position
      FROM muse_generation_runs AS run
      JOIN json_each(run.sunoAudio, '$.staged') AS stage
     WHERE run.noticeDismissedAt IS NULL
  `)
    .all();
  for (const { runId, position } of stages) {
    if (typeof position === "string" && /^(?:[1-9]|1[0-6])$/.test(position)) {
      held.add(sunoAudioStage(mediaDir, runId, Number(position)).path);
    }
  }

  const rawRuns = sqlite
    .query<{ runId: string; audio: string }, []>(`
    SELECT runId, sunoAudio AS audio
      FROM muse_generation_runs
     WHERE noticeDismissedAt IS NULL AND execution = 'succeeded'
       AND providerJobId = json_extract(sunoAudio, '$.taskId')
       AND json_type(sunoAudio, '$.rawStaged') = 'object'
  `)
    .all();
  for (const { runId, audio } of rawRuns) {
    const saved: unknown = JSON.parse(audio);
    if (
      !(
        isRecord(saved) &&
        isRecord(saved.rawStaged) &&
        isGenerationAudioTakeSet(saved.takeSet)
      )
    ) {
      continue;
    }
    for (const slot of saved.takeSet.slots) {
      if (slot.status !== "pending" && slot.status !== "unavailable") {
        continue;
      }
      const raw = saved.rawStaged[String(slot.position)];
      if (
        !isRecord(raw) ||
        typeof raw.trackId !== "string" ||
        raw.trackId !== slot.trackId ||
        typeof raw.byteLength !== "number" ||
        !Number.isSafeInteger(raw.byteLength) ||
        typeof raw.sha256 !== "string" ||
        !/^[a-f0-9]{64}$/.test(raw.sha256)
      ) {
        continue;
      }
      const stage = sunoAudioStage(mediaDir, runId, slot.position);
      if (
        await recoverSunoRawStage(stage, {
          trackId: raw.trackId,
          byteLength: raw.byteLength,
          sha256: raw.sha256,
        })
      ) {
        held.add(stage.path);
      }
    }
  }

  for (const file of files) {
    const path = join(dir, file.name);
    if (
      (file.isFile() || file.isSymbolicLink()) &&
      /^[a-f0-9]{64}\.take-(?:[1-9]|1[0-6])\.(?:media|part)$/.test(file.name) &&
      !held.has(path)
    ) {
      await rm(path, { force: true });
    }
  }
}
