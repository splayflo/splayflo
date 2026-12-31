import type { CatalogFetch } from "@/core/llm/types";
import type { ProviderVideoStreamResult } from "@/core/llm/video/types";
import { MEDIA_SNIFF_BYTES } from "@/domains/muse/constants";
import { isRecord } from "@/types/typeguards";
import { sniffStreamPrefix } from "@/utils/sniffStreamPrefix";
import { fetchFalMedia } from "./fetchFalMedia";

/** Decode only the reviewed singular audio file and inspect its actual bytes. */
export async function decodeFalAudioOutput(args: {
  output: unknown;
  decoder: { id: string; version: number; field?: string };
  fetchFn: CatalogFetch;
  signal: AbortSignal;
}): Promise<ProviderVideoStreamResult> {
  const file = isRecord(args.output) ? args.output.audio : undefined;
  if (
    args.decoder.id !== "audio-url" ||
    args.decoder.version !== 1 ||
    args.decoder.field !== "audio" ||
    !isRecord(file) ||
    typeof file.url !== "string" ||
    !file.url.startsWith("https://")
  ) {
    return {
      ok: false,
      code: "failed",
      error: "fal returned no valid HTTPS audio URL",
    };
  }
  const download = await fetchFalMedia(args.fetchFn, file.url, args.signal);
  if (!download.ok) {
    return download;
  }
  const { response } = download;
  if (response.status === 404 || response.status === 410) {
    return {
      ok: false,
      code: "missing",
      error: "fal no longer holds the audio file",
    };
  }
  if (!(response.ok && response.body)) {
    return {
      ok: false,
      code: "retryable",
      error: `Audio download failed (${response.status})`,
    };
  }
  const sniffed = await sniffStreamPrefix(response.body, MEDIA_SNIFF_BYTES);
  if (sniffed.mediaType !== "audio/mpeg" && sniffed.mediaType !== "audio/wav") {
    await sniffed.stream.cancel();
    return {
      ok: false,
      code: "failed",
      error: "fal returned invalid audio bytes",
    };
  }
  const size = Number(response.headers.get("content-length"));
  return {
    ok: true,
    stream: sniffed.stream,
    mediaType: sniffed.mediaType,
    ...(Number.isFinite(size) && size > 0 ? { contentLength: size } : {}),
  };
}
