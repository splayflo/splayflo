import {
  HOST_LABELS,
  parseModelRef,
  providerWithoutEndpoints,
} from "@splayflo/models";
import { HOST_API_KEY_ENV } from "./constants";
import { isHostConfigured } from "./isHostConfigured";
import { defaultHostId, getActiveProvider, getProviderById } from "./provider";
import { providerIdForHost } from "./providerIdForHost";
import type { LlmProvider } from "./types";

export type ResolvedModelRef =
  | { ok: true; provider: LlmProvider; modelId: string }
  | { ok: false; status: 400; error: string };

/**
 * Only an explicit `mock: true`, or `LLM_PROVIDER=mock`, mocks. A reference
 * with a reserved provider prefix must never reach the default adapter.
 * Kie requires explicit IDs to avoid rerouting older work.
 */
export function resolveModelRef(
  ref: string,
  mock: boolean | undefined
): ResolvedModelRef {
  const unavailable = providerWithoutEndpoints(ref);
  if (unavailable) {
    return { ok: false, status: 400, error: unavailable.reason };
  }
  const parsed = parseModelRef(ref);
  const modelId = parsed?.modelId ?? ref;
  if (mock === true || getActiveProvider().id === "mock") {
    return { ok: true, provider: getProviderById("mock"), modelId };
  }
  if (parsed === undefined) {
    if (getActiveProvider().id === "kie") {
      return {
        ok: false,
        status: 400,
        error:
          "Choose an explicit host:model ID for this older card before running it with Kie.",
      };
    }
    return {
      ok: true,
      provider: getProviderById(providerIdForHost(defaultHostId())),
      modelId,
    };
  }
  if (!isHostConfigured(parsed.host)) {
    return {
      ok: false,
      status: 400,
      error: `${HOST_LABELS[parsed.host]} is not configured: set ${HOST_API_KEY_ENV[parsed.host]}`,
    };
  }
  return {
    ok: true,
    provider: getProviderById(providerIdForHost(parsed.host)),
    modelId,
  };
}
