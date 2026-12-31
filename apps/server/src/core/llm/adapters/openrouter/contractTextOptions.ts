import type { TextRequest } from "@/core/llm/types";
export function contractTextOptions(
  route: NonNullable<TextRequest["contractRoute"]>
) {
  if (route.host !== "openrouter" || route.policy.kind === "exact-endpoint") {
    throw new Error("OpenRouter cannot express the accepted text route");
  }
  const policy = route.policy;
  const provider =
    policy.kind === "pinned"
      ? {
          only: [policy.provider],
          order: [policy.provider],
          allow_fallbacks: false,
          require_parameters: true,
        }
      : policy.kind === "reviewed-set"
        ? {
            only: [...policy.providers],
            order: [...policy.fallbackOrder],
            allow_fallbacks: true,
            require_parameters: true,
          }
        : undefined;
  return {
    openrouter: {
      ...(provider ? { provider } : {}),
      ...(route.openaiEffort
        ? { reasoning: { effort: route.openaiEffort } }
        : {}),
    },
  };
}
