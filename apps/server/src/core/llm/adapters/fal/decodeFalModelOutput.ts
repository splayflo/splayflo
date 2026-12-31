import type { ModelFileDecoder } from "@splayflo/models";
import { MESHY_T25_ENDPOINT } from "@splayflo/models/contracts/models/fal/meshyT25";
import { MODEL3D_NO_MATCH } from "@splayflo/wire";
import type { CatalogFetch } from "@/core/llm/types";
import type { ProviderVideoStreamResult } from "@/core/llm/video/types";
import { MEDIA_SNIFF_BYTES } from "@/domains/muse/constants";
import { isRecord } from "@/types/typeguards";
import { getErrorMessage } from "@/utils/getErrorMessage";
import { sniffStreamPrefix } from "@/utils/sniffStreamPrefix";
import { pickModelFilePaths } from "./pickModelFilePaths";

const NO_FILE = "fal returned no model file";

/** The value at a dotted path of fal's answer, or undefined. */
function readPath(output: unknown, path: string): unknown {
  let value: unknown = output;
  for (const key of path.split(".")) {
    if (!isRecord(value)) {
      return undefined;
    }
    value = value[key];
  }
  return value;
}

/** A path's value is nothing when it is missing, null, `[]` or `{}`. */
function isNothing(value: unknown): boolean {
  if (value === undefined || value === null) {
    return true;
  }
  if (Array.isArray(value)) {
    return value.length === 0;
  }
  return isRecord(value) && Object.keys(value).length === 0;
}

/** An https URL string, or the `url` of fal's file object. */
function urlOf(value: unknown): string | undefined {
  const url = isRecord(value) ? value.url : value;
  if (typeof url !== "string" || !url.startsWith("https://")) {
    return undefined;
  }
  const parsed = URL.parse(url);
  return parsed &&
    parsed.protocol === "https:" &&
    !parsed.username &&
    !parsed.password
    ? url
    : undefined;
}

async function decodeMeshyCandidates(
  urls: IterableIterator<string>,
  fetchFn: CatalogFetch,
  signal: AbortSignal
): Promise<ProviderVideoStreamResult> {
  let unavailable = false;
  for (const url of urls) {
    let response: Response;
    try {
      response = await fetchFn(url, { signal, redirect: "error" });
    } catch (cause) {
      return { ok: false, code: "retryable", error: getErrorMessage(cause) };
    }
    if (response.status === 404 || response.status === 410) {
      unavailable = true;
      await response.body?.cancel().catch(() => undefined);
      continue;
    }
    if (!(response.ok && response.body)) {
      await response.body?.cancel().catch(() => undefined);
      return {
        ok: false,
        code: "retryable",
        error: `fal model download failed (${response.status})`,
      };
    }
    const length = Number(response.headers.get("content-length"));
    return {
      ok: true,
      stream: response.body,
      mediaType: "model/gltf-binary",
      ...(Number.isSafeInteger(length) && length > 0
        ? { contentLength: length }
        : {}),
      nextCandidate: () => decodeMeshyCandidates(urls, fetchFn, signal),
    };
  }
  return unavailable
    ? { ok: false, code: "missing", error: "model3d_expired_result" }
    : { ok: false, code: "failed", error: "model3d_invalid_result" };
}

/**
 * Reads a 3D model file out of fal's answer by the decoder's ordered paths
 * (the override's when the job's settings pick it), downloads each, types it
 * by its bytes and keeps the first GLB or FBX. One URL named twice is fetched
 * once. A download that fails is retried as a whole, never skipped for the next
 * path: skipping could hand a paid textured run its untextured base.
 */
export async function decodeFalModelOutput(args: {
  output: unknown;
  decoder: ModelFileDecoder;
  settings?: Readonly<Record<string, unknown>>;
  fetchFn: CatalogFetch;
  endpointId?: string;
  signal: AbortSignal;
}): Promise<ProviderVideoStreamResult> {
  const { output, decoder, settings, fetchFn, signal } = args;
  if (args.endpointId === MESHY_T25_ENDPOINT) {
    const urls = new Set(
      pickModelFilePaths(decoder, settings).flatMap((path) => {
        const url = urlOf(readPath(output, path));
        return url ? [url] : [];
      })
    );
    return decodeMeshyCandidates(urls.values(), fetchFn, signal);
  }
  const noMatch = {
    ok: false,
    code: "failed",
    error: MODEL3D_NO_MATCH,
  } satisfies ProviderVideoStreamResult;
  if (
    decoder.noMatchPath !== undefined &&
    isNothing(readPath(output, decoder.noMatchPath))
  ) {
    return noMatch;
  }
  const tried = new Set<string>();
  for (const path of pickModelFilePaths(decoder, settings)) {
    const url = urlOf(readPath(output, path));
    if (url === undefined || tried.has(url)) {
      continue;
    }
    tried.add(url);
    let response: Response;
    try {
      response = await fetchFn(url, { signal, redirect: "error" });
    } catch (cause) {
      return { ok: false, code: "retryable", error: getErrorMessage(cause) };
    }
    if (response.status === 404 || response.status === 410) {
      response.body?.cancel().catch(() => undefined);
      return {
        ok: false,
        code: "missing",
        error: "fal no longer holds the model file",
      };
    }
    if (!(response.ok && response.body)) {
      response.body?.cancel().catch(() => undefined);
      return {
        ok: false,
        code: "retryable",
        error: `fal model download failed (${response.status})`,
      };
    }
    const declared = Number(response.headers.get("content-length"));
    const sniffed = await sniffStreamPrefix(response.body, MEDIA_SNIFF_BYTES);
    if (
      sniffed.mediaType === "model/gltf-binary" ||
      sniffed.mediaType === "application/vnd.autodesk.fbx"
    ) {
      return {
        ok: true,
        stream: sniffed.stream,
        mediaType: sniffed.mediaType,
        ...(Number.isFinite(declared) && declared > 0
          ? { contentLength: declared }
          : {}),
      };
    }
    await sniffed.stream.cancel().catch(() => undefined);
  }
  return decoder.noMatchPath === undefined
    ? { ok: false, code: "failed", error: NO_FILE }
    : noMatch;
}
