import type { ModelRef } from "../types";
import { isHostId } from "./isHostId";

/**
 * Splits `host:model` at the first `:`. `undefined` means the text before it
 * is not a host, or there is no `:`, which is how a legacy bare id
 * (`google/gemini-3-pro-image`) reads.
 */
export function parseModelRef(ref: string): ModelRef | undefined {
  const colon = ref.indexOf(":");
  if (colon <= 0) {
    return undefined;
  }
  const host = ref.slice(0, colon);
  const modelId = ref.slice(colon + 1);
  if (modelId === "" || !isHostId(host)) {
    return undefined;
  }
  return { host, modelId };
}
