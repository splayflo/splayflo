type GatewayOptionValue =
  | string
  | number
  | { [key: string]: GatewayOptionValue };
type GatewayProviderOptions = Record<
  string,
  { [key: string]: GatewayOptionValue }
>;

export function reasoningProviderOptions(
  modelId: string,
  maxOutputTokens: number
): GatewayProviderOptions {
  if (modelId.startsWith("openai/")) {
    return { openai: { reasoningEffort: "high" } };
  }

  if (modelId.startsWith("anthropic/")) {
    const version = modelId.match(
      /claude-(?:(?:opus|sonnet|haiku)-)?(\d+)(?:\.(\d+))?/
    );
    const major = Number.parseInt(version?.[1] ?? "0", 10);
    const minor = Number.parseInt(version?.[2] ?? "0", 10);
    if (major > 4 || (major === 4 && minor >= 6)) {
      return { anthropic: { thinking: { type: "adaptive" } } };
    }
    return {
      anthropic: {
        thinking: { budgetTokens: Math.floor(maxOutputTokens * 0.8) },
      },
    };
  }

  if (modelId.startsWith("google/")) {
    const version = modelId.match(/gemini-(\d+)(?:\.(\d+))?/);
    const major = Number.parseInt(version?.[1] ?? "0", 10);
    if (major < 3) {
      return {
        google: { thinkingBudget: Math.floor(maxOutputTokens * 0.8) },
      };
    }
    return { google: { thinkingLevel: "high" } };
  }

  return {};
}
