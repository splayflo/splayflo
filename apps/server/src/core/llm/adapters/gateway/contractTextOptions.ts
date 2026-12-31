import type { TextRequest } from "@/core/llm/types";

export function contractTextOptions(
  route: NonNullable<TextRequest["contractRoute"]>
) {
  if (route.host !== "vercel" || route.policy.kind === "exact-endpoint") {
    throw new Error("Gateway cannot express the accepted text route");
  }
  const policy = route.policy;
  return {
    gateway: {
      ...(policy.kind === "pinned"
        ? { only: [policy.provider], order: [policy.provider] }
        : policy.kind === "reviewed-set"
          ? { only: [...policy.providers], order: [...policy.fallbackOrder] }
          : {}),
      ...(route.acceptsImages ? { has: ["vision"] } : {}),
    },
    ...(route.openaiEffort
      ? { openai: { reasoningEffort: route.openaiEffort } }
      : {}),
  };
}
