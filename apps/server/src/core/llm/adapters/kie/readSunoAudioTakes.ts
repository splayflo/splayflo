import type { SunoAudioTake } from "@/core/llm/video/sunoAudioTakes";
import { isRecord } from "@/types/typeguards";
import { approvedKieResultUrl } from "./allowedKieUrl";

/** Read only final audio URLs, retaining positions for incomplete or contradictory entries. */
export function readSunoAudioTakes(
  tracks: readonly unknown[],
  origins: readonly string[]
): SunoAudioTake[] {
  const takes: SunoAudioTake[] = [];
  const firstById = new Map<
    string,
    { index: number; signatures: Set<string> }
  >();
  for (const [index, raw] of tracks.entries()) {
    const item = isRecord(raw) ? raw : {};
    const position = index + 1;
    const title =
      typeof item.title === "string" && item.title.trim()
        ? item.title
        : "Untitled audio";
    const trackId = item.id;
    if (typeof trackId !== "string" || !trackId.trim()) {
      takes.push({ position, title, trackId: null, status: "missing-id" });
      continue;
    }
    const audio = item.audio_url;
    const finalUrl = typeof audio === "string" ? audio.trim() : "";
    const missingFinalUrl =
      audio === undefined ||
      audio === null ||
      (typeof audio === "string" && !finalUrl);
    const signature = JSON.stringify([title, finalUrl, missingFinalUrl]);
    const previous = firstById.get(trackId);
    if (previous) {
      if (!previous.signatures.has(signature)) {
        previous.signatures.add(signature);
        const first = takes[previous.index];
        if (first) {
          takes[previous.index] = {
            position: first.position,
            title: first.title,
            trackId,
            status: "conflicting-id",
          };
        }
        takes.push({ position, title, trackId, status: "conflicting-id" });
      }
      continue;
    }
    firstById.set(trackId, {
      index: takes.length,
      signatures: new Set([signature]),
    });
    const url = approvedKieResultUrl(finalUrl, origins);
    takes.push(
      url
        ? { position, title, trackId, status: "available", source: url.href }
        : {
            position,
            title,
            trackId,
            status: "unavailable",
            reason: missingFinalUrl
              ? "missing-final-url"
              : "untrusted-final-url",
          }
    );
  }
  return takes;
}
