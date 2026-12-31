import {
  MAX_SUNO_AUDIO_TAKES,
  type SunoAudioTakeList,
} from "@/core/llm/video/sunoAudioTakes";
import { isRecord } from "@/types/typeguards";
import type { SunoAudioEndpoint } from "./sunoAudioOrigins";

type TrackLists =
  | { ok: true; lists: readonly (readonly unknown[])[] }
  | Exclude<SunoAudioTakeList, { ok: true }>;

const UNCONFIRMED_RESULT = {
  ok: false,
  code: "retryable",
  error: "Kie.ai did not confirm the Suno audio result identity or success",
} satisfies TrackLists;

function declaredLists(
  value: unknown,
  taskId: string,
  model: SunoAudioEndpoint
): TrackLists {
  const lists: (readonly unknown[])[] = [];
  if (!isRecord(value)) {
    return { ok: true, lists };
  }
  const documented = Array.isArray(value.data) ? value.data : undefined;
  if (
    (documented !== undefined || value.resultObject !== undefined) &&
    ((value.taskId !== undefined && value.taskId !== taskId) ||
      (value.model !== undefined && value.model !== model))
  ) {
    return UNCONFIRMED_RESULT;
  }
  if (documented !== undefined) {
    lists.push(documented);
  }
  if (value.resultObject !== undefined) {
    const inner = value.resultObject;
    if (
      !isRecord(inner) ||
      inner.code !== 200 ||
      inner.success === false ||
      inner.taskId !== taskId ||
      (inner.model !== undefined && inner.model !== model) ||
      !Array.isArray(inner.lyricsData)
    ) {
      return UNCONFIRMED_RESULT;
    }
    lists.push(inner.lyricsData);
  }
  return { ok: true, lists };
}

function readResultMirror(value: unknown): unknown {
  if (typeof value !== "string") {
    return undefined;
  }
  try {
    return JSON.parse(value);
  } catch {
    return undefined;
  }
}

/** Compare consumed fields and original positions. Previews and artwork carry no authority. */
function trackFields(list: readonly unknown[]): unknown[] {
  return list.map((item) =>
    isRecord(item)
      ? {
          id: item.id,
          title: item.title,
          audioUrl: item.audio_url,
        }
      : null
  );
}

/** Both provider response shapes can attest to the final list. The legacy JSON mirror cannot supply a missing result. */
export function readSunoTerminalTracks(
  response: unknown,
  resultJson: unknown,
  taskId: string,
  model: SunoAudioEndpoint
):
  | { ok: true; tracks: readonly unknown[] }
  | Exclude<SunoAudioTakeList, { ok: true }> {
  const primary = declaredLists(response, taskId, model);
  if (!primary.ok) {
    return primary;
  }
  const mirror = declaredLists(readResultMirror(resultJson), taskId, model);
  if (!mirror.ok) {
    return mirror;
  }
  const lists = [...primary.lists, ...mirror.lists];
  if (lists.some((list) => list.length > MAX_SUNO_AUDIO_TAKES)) {
    return {
      ok: false,
      code: "failed",
      error: `Kie.ai returned more than ${MAX_SUNO_AUDIO_TAKES} audio takes`,
      diagnostic: "suno_manifest_limit",
    };
  }
  const tracks = primary.lists[0];
  if (!tracks) {
    return { ok: true, tracks: [] };
  }
  const fields = trackFields(tracks);
  if (
    lists
      .slice(1)
      .some((other) => !Bun.deepEquals(fields, trackFields(other), true))
  ) {
    return {
      ok: false,
      code: "retryable",
      error: "Kie.ai returned conflicting final audio lists",
    };
  }
  return { ok: true, tracks };
}
