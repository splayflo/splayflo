import type { ProviderId } from "@/core/llm/provider";
import { resolveModelRef } from "@/core/llm/resolveModelRef";

export type ResolvedVideoHost =
  | { ok: true; provider: ProviderId; modelId: string }
  | { ok: false; error: string };

export function resolveVideoHost(
  model: string,
  mock: boolean | undefined
): ResolvedVideoHost {
  const resolved = resolveModelRef(model, mock);
  return resolved.ok
    ? { ok: true, provider: resolved.provider.id, modelId: resolved.modelId }
    : { ok: false, error: resolved.error };
}
