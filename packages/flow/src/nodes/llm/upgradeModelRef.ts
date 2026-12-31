import { formatModelRef, parseModelRef } from "@splayflo/models";
import { LEGACY_SLASH_REF_HOSTS } from "./constants";

/**
 * Rewrites a saved `modelRef` from the old `host/model` form to `host:model`;
 * `gateway` became `vercel`. Only the `modelRef` field may be upgraded: it was
 * always written with a host prefix, so its first segment is never a vendor.
 */
export function upgradeModelRef(ref: string): string {
  if (parseModelRef(ref) !== undefined) {
    return ref;
  }
  const slash = ref.indexOf("/");
  const host =
    slash > 0 ? LEGACY_SLASH_REF_HOSTS.get(ref.slice(0, slash)) : undefined;
  const modelId = ref.slice(slash + 1);
  return host === undefined || modelId === ""
    ? ref
    : formatModelRef(host, modelId);
}
