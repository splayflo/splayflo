import type { HostId } from "@splayflo/models";
export const NAME_MAX_CHARS = 32;

export const NAME_STOP_WORDS = [
  "a",
  "an",
  "and",
  "at",
  "but",
  "by",
  "for",
  "in",
  "nor",
  "of",
  "on",
  "or",
  "the",
  "to",
  "with",
] satisfies readonly string[];

/** Naming reads a sample, never a whole document. */
export const NAME_INPUT_MAX_CHARS = 2000;

/**
 * Naming uses one model per modality. Both must answer without reasoning,
 * because the route budgets 24 output tokens and reasoning models break that
 * budget in two different ways:
 *
 * - They obey the cap and spend all of it on reasoning, returning an empty
 *   completion. Confirmed empty at 24 tokens: openai/gpt-5-nano,
 *   openai/gpt-oss-20b, stepfun/step-3.5-flash, xiaomi/mimo-v2.5,
 *   zai/glm-5.3-flash, minimax/minimax-m2.7-free.
 * - They ignore the cap outright. alibaba/qwen3.7-flash, the model this route
 *   used to call, answered a 24-token request with 7800 output tokens — 325x
 *   the budget, billed in full, 71.31s per naming. sanitizeNodeName takes the
 *   first line, so the preamble never surfaced and the defect stayed hidden.
 *
 * maxOutputTokens is a request, not a guarantee. A candidate is only cleared
 * once its measured output token count comes back inside the budget.
 *
 * openai/gpt-4.1-nano named images until OpenAI retired it on 2026-10-23.
 * Its replacement, openai/gpt-6-luna, is a reasoning model (reasoning on at
 * medium effort by default on OpenRouter), so image naming sends
 * NAME_IMAGE_EFFORT to switch reasoning off. Measured 2026-10-23 on Vercel:
 * 10 output tokens.
 */

/** Hosted identities are distinct: no vendor-prefix aliasing. */
export const NAME_MODELS_BY_HOST: Partial<
  Record<HostId, { text: string; image: string }>
> = {
  vercel: {
    text: "vercel:meta/llama-3.1-8b",
    image: "vercel:openai/gpt-6-luna",
  },
  openrouter: {
    text: "openrouter:meta-llama/llama-3.1-8b-instruct",
    image: "openrouter:openai/gpt-6-luna",
  },
};

/** The image naming model's reasoning effort: none, so the 24 tokens go to the name. */
export { NAME_IMAGE_EFFORT } from "@splayflo/models/contracts/routing/supportsMuseAction";
