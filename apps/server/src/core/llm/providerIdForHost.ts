import type { HostId } from "@splayflo/models";
import type { ProviderId } from "./provider";

/**
 * The `vercel` host runs on the adapter whose id is still `gateway`: stored
 * video rows and `LLM_PROVIDER` spell it that way.
 */
export function providerIdForHost(host: HostId): ProviderId {
  return host === "vercel" ? "gateway" : host;
}
