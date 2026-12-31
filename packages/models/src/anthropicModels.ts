import type { AnthropicModelEntry } from "./types";

const OVERVIEW =
  "Anthropic models overview, platform.claude.com/docs/en/about-claude/models/overview, Compare models table";

/**
 * Display facts for the Claude rows on the direct Claude API. The Models API
 * publishes no prices, so they come from the overview table. Haiku 5.5 bills
 * "from" its listed rate: that is the base tier, the one every text row shows.
 * No release date is published there, so the catalog keeps 0 (unknown).
 */
export const ANTHROPIC_MODELS: readonly AnthropicModelEntry[] = [
  {
    id: "claude-fable-5-1",
    name: "Claude Fable 5.1",
    contextLength: 1_000_000,
    promptPrice: 0.000_01,
    completionPrice: 0.000_05,
    verifiedAt: "2026-10-16",
    evidence: OVERVIEW,
  },
  {
    id: "claude-opus-5-5",
    name: "Claude Opus 5.5",
    contextLength: 1_000_000,
    promptPrice: 0.000_004,
    completionPrice: 0.000_02,
    verifiedAt: "2026-10-16",
    evidence: OVERVIEW,
  },
  {
    id: "claude-sonnet-5-5",
    name: "Claude Sonnet 5.5",
    contextLength: 1_000_000,
    promptPrice: 0.000_002,
    completionPrice: 0.000_01,
    verifiedAt: "2026-10-16",
    evidence: OVERVIEW,
  },
  {
    id: "claude-haiku-5-5",
    name: "Claude Haiku 5.5",
    contextLength: 1_000_000,
    promptPrice: 0.000_000_1,
    completionPrice: 0.000_000_5,
    verifiedAt: "2026-10-16",
    evidence: OVERVIEW,
  },
];
