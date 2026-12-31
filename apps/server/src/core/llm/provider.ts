import { type HostId, providerWithoutEndpoints } from "@splayflo/models";
import type { LlmProvider } from "./types";

const PROVIDER_IDS = [
  "gateway",
  "openrouter",
  "fal",
  "anthropic",
  "kie",
  "mock",
] as const;

export type ProviderId = (typeof PROVIDER_IDS)[number];

/** Default is the Vercel AI Gateway adapter. */
export function resolveProviderId(value: string | undefined): ProviderId {
  if (value === undefined || value === "") {
    return "gateway";
  }
  const match = PROVIDER_IDS.find((id) => id === value);
  if (match === undefined) {
    const unavailable = providerWithoutEndpoints(value);
    if (unavailable) {
      throw new Error(`Invalid LLM_PROVIDER. ${unavailable.reason}`);
    }
    throw new Error(
      `Unknown LLM_PROVIDER: ${value}. Expected one of: ${PROVIDER_IDS.join(", ")}`
    );
  }
  return match;
}

const registry = new Map<ProviderId, LlmProvider>();
let activeId: ProviderId | undefined;

/** Card creation also runs in catalog-only tools before adapters register. */
export function creationProviderId(): ProviderId {
  return activeId ?? resolveProviderId(process.env.LLM_PROVIDER);
}

/**
 * Only for creating a NEW row. Every operation on an existing job must use
 * `getProviderById(row.provider)`: changing `LLM_PROVIDER` must not orphan a
 * live job, and a Gateway process must still be able to poll an OpenRouter row.
 */
export function getActiveProvider(): LlmProvider {
  if (activeId === undefined) {
    throw new Error("No active LLM provider selected");
  }
  return getProviderById(activeId);
}

export function getProviderById(id: ProviderId): LlmProvider {
  const provider = registry.get(id);
  if (provider === undefined) {
    throw new Error(`LLM provider "${id}" is not registered`);
  }
  return provider;
}

export function registerProvider(provider: LlmProvider): void {
  const { id } = provider;
  if (!PROVIDER_IDS.includes(id)) {
    throw new Error(`Unknown LLM provider id: ${id}`);
  }
  if (registry.has(id)) {
    throw new Error(`LLM provider "${id}" is already registered`);
  }
  registry.set(id, provider);
}

export function setActiveProviderId(id: ProviderId): void {
  activeId = id;
}

/** Test-only reset so a suite can swap adapters. */
export function resetProviders(): void {
  registry.clear();
  activeId = undefined;
}

/** Only for legacy IDs. Kie models have always required a host prefix.
 * Preserve the older local launcher's Vercel namespace when switching to Kie.
 */
export function defaultHostId(): HostId {
  const id = getActiveProvider().id;
  return id === "mock" || id === "gateway" || id === "kie" ? "vercel" : id;
}
