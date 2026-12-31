import type { HostId } from "../types";

/** `host:model`. The model id keeps its own slashes. */
export function formatModelRef(host: HostId, modelId: string): string {
  return `${host}:${modelId}`;
}
