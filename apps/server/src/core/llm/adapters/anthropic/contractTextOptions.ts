import type { TextRequest } from "@/core/llm/types";

/**
 * The Claude API serves each model itself: there is no provider to pin and no
 * route to choose, so only the host's own routing can be expressed. The one
 * option it carries is an admitted effort.
 */
export function contractTextOptions(
  route: NonNullable<TextRequest["contractRoute"]>
): Record<string, Record<string, string>> {
  if (route.host !== "anthropic" || route.policy.kind !== "host-managed-core") {
    throw new Error("The Claude API cannot express the accepted text route");
  }
  return route.effort ? { anthropic: { effort: route.effort } } : {};
}
