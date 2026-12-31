import {
  isHostId,
  type LlmModality,
  MODEL_CATALOG_VERSION,
  type ModelCapabilities,
  type ModelSummary,
} from "@splayflo/models";
import type { ProviderId } from "@/core/llm/provider";

const DEFAULT_CACHE_DIR = ".cache/model-catalog";

/**
 * Overridable so tests never write to the directory a running dev server reads
 * from. Without it `bun test` overwrites the live catalog with its fixtures and
 * the app then serves a one-entry, wrongly ordered model list until the cache
 * is cleared by hand.
 */
function cacheDir(): string {
  return process.env.MODEL_CATALOG_CACHE_DIR ?? DEFAULT_CACHE_DIR;
}

function cachePath(
  providerId: ProviderId,
  outputModality: LlmModality
): string {
  return `${cacheDir()}/${providerId}/${outputModality}.json`;
}

function isModelCapabilities(value: unknown): value is ModelCapabilities {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  return (
    "path" in value &&
    (value.path === "chat" ||
      value.path === "image" ||
      value.path === "video" ||
      value.path === "audio" ||
      value.path === "model") &&
    "acceptsImageInput" in value &&
    typeof value.acceptsImageInput === "boolean" &&
    "supportsMask" in value &&
    typeof value.supportsMask === "boolean" &&
    "settings" in value &&
    Array.isArray(value.settings) &&
    value.settings.every((entry) => typeof entry === "string") &&
    "imageInputSource" in value &&
    typeof value.imageInputSource === "string" &&
    "settingsSource" in value &&
    typeof value.settingsSource === "string"
  );
}

function isModelSummary(value: unknown): value is ModelSummary {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  // The cache holds discovery inventory only. A row that carries its own
  // operation facts claims an authority the registry alone may grant.
  if ("operationProjection" in value || "operationSummaries" in value) {
    return false;
  }
  return (
    "id" in value &&
    typeof value.id === "string" &&
    "name" in value &&
    typeof value.name === "string" &&
    "provider" in value &&
    typeof value.provider === "string" &&
    "host" in value &&
    typeof value.host === "string" &&
    isHostId(value.host) &&
    "outputModality" in value &&
    (value.outputModality === "text" ||
      value.outputModality === "image" ||
      value.outputModality === "video" ||
      value.outputModality === "audio" ||
      value.outputModality === "model") &&
    "inputModalities" in value &&
    Array.isArray(value.inputModalities) &&
    value.inputModalities.every((entry) => typeof entry === "string") &&
    "contextLength" in value &&
    typeof value.contextLength === "number" &&
    "promptPrice" in value &&
    typeof value.promptPrice === "number" &&
    "completionPrice" in value &&
    typeof value.completionPrice === "number" &&
    "imagePrice" in value &&
    typeof value.imagePrice === "number" &&
    "createdAt" in value &&
    typeof value.createdAt === "number" &&
    "supportsReasoning" in value &&
    typeof value.supportsReasoning === "boolean" &&
    "capabilities" in value &&
    isModelCapabilities(value.capabilities)
  );
}

/** Disk persistence is useful for local development, but not production. */
export function isDiskCacheEnabled(): boolean {
  return process.env.NODE_ENV !== "production";
}

export async function readDiskCache(
  providerId: ProviderId,
  outputModality: LlmModality
): Promise<ModelSummary[] | undefined> {
  if (!isDiskCacheEnabled()) {
    return undefined;
  }
  try {
    const file = Bun.file(cachePath(providerId, outputModality));
    if (!(await file.exists())) {
      return undefined;
    }
    const payload: unknown = await file.json();
    if (
      typeof payload !== "object" ||
      payload === null ||
      !("version" in payload) ||
      payload.version !== MODEL_CATALOG_VERSION ||
      !("models" in payload) ||
      !Array.isArray(payload.models)
    ) {
      return undefined;
    }
    // All valid or nothing. A `filter` here silently deletes models written by
    // an older build, and a half-empty catalog is worse than a cold one.
    return payload.models.every(isModelSummary) ? payload.models : undefined;
  } catch {
    return undefined;
  }
}

export async function writeDiskCache(
  providerId: ProviderId,
  outputModality: LlmModality,
  models: readonly ModelSummary[]
): Promise<void> {
  if (!isDiskCacheEnabled()) {
    return;
  }
  try {
    await Bun.$`mkdir -p ${cacheDir()}/${providerId}`;
    await Bun.write(
      cachePath(providerId, outputModality),
      JSON.stringify({ version: MODEL_CATALOG_VERSION, models })
    );
  } catch {
    // Cache persistence is best effort and must never break a request.
  }
}
