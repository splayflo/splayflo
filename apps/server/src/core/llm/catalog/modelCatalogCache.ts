import {
  isLlmModality,
  type LlmModality,
  type ModelSummary,
} from "@splayflo/models";
import { getProviderById, type ProviderId } from "@/core/llm/provider";
import type { CatalogFetch } from "@/core/llm/types";
import { readDiskCache, writeDiskCache } from "./catalogDiskCache";

const TTL_MS = 60 * 60 * 1000;

export type ModelCatalogResult = {
  models: ModelSummary[];
  fetchedAt: number;
  stale: boolean;
};

type CacheEntry = {
  models: ModelSummary[];
  fetchedAt: number;
};

const cache = new Map<string, CacheEntry>();
const refreshes = new Map<string, Promise<CacheEntry>>();

function cacheKey(providerId: ProviderId, modality: LlmModality): string {
  return `${providerId}:${modality}`;
}

export function resetModelCatalogCache(): void {
  cache.clear();
  refreshes.clear();
}

async function fetchAndStore(
  providerId: ProviderId,
  outputModality: LlmModality,
  now: number,
  fetchFn: CatalogFetch | undefined
): Promise<CacheEntry> {
  const fetched = await getProviderById(providerId).fetchCatalog(
    outputModality,
    fetchFn
  );
  for (const [modality, models] of Object.entries(fetched)) {
    if (isLlmModality(modality) && models !== undefined) {
      cache.set(cacheKey(providerId, modality), { models, fetchedAt: now });
      await writeDiskCache(providerId, modality, models);
    }
  }
  return { models: fetched[outputModality] ?? [], fetchedAt: now };
}

/** Every caller that needs a provider's modality shares the fetch in flight. */
function refresh(
  providerId: ProviderId,
  outputModality: LlmModality,
  now: number,
  fetchFn: CatalogFetch | undefined
): Promise<CacheEntry> {
  const key = cacheKey(providerId, outputModality);
  const inFlight = refreshes.get(key);
  if (inFlight !== undefined) {
    return inFlight;
  }
  const pending = fetchAndStore(
    providerId,
    outputModality,
    now,
    fetchFn
  ).finally(() => {
    if (refreshes.get(key) === pending) {
      refreshes.delete(key);
    }
  });
  refreshes.set(key, pending);
  return pending;
}

/**
 * A failed refresh leaves the stale entry in place, and the next stale read
 * starts another one.
 */
function refreshInBackground(
  providerId: ProviderId,
  outputModality: LlmModality,
  now: number,
  fetchFn: CatalogFetch | undefined
): void {
  refresh(providerId, outputModality, now, fetchFn).catch(() => undefined);
}

/**
 * Stale-while-revalidate. A cached catalog past its TTL answers at once and
 * one background fetch replaces it; only a cold cache waits on the upstream.
 * Waiting on every expiry held the first request of each hour on a live fetch,
 * long enough to time out a page load that waits for network idle.
 */
export async function getModelCatalog(
  providerId: ProviderId,
  outputModality: LlmModality,
  options: { now?: number; fetchFn?: CatalogFetch } = {}
): Promise<ModelCatalogResult> {
  const now = options.now ?? Date.now();
  const cached = cache.get(cacheKey(providerId, outputModality));

  if (cached !== undefined && now - cached.fetchedAt < TTL_MS) {
    return { models: cached.models, fetchedAt: cached.fetchedAt, stale: false };
  }

  if (cached !== undefined) {
    refreshInBackground(providerId, outputModality, now, options.fetchFn);
    return { models: cached.models, fetchedAt: cached.fetchedAt, stale: true };
  }

  // The disk file carries no fetch time, so its age is unknown: always stale.
  const diskModels = await readDiskCache(providerId, outputModality);
  if (diskModels !== undefined) {
    refreshInBackground(providerId, outputModality, now, options.fetchFn);
    return { models: diskModels, fetchedAt: now, stale: true };
  }

  const fetched = await refresh(
    providerId,
    outputModality,
    now,
    options.fetchFn
  );
  return { models: fetched.models, fetchedAt: fetched.fetchedAt, stale: false };
}
