import { ANTHROPIC_FABLE51_TEXT } from "@splayflo/models/contracts/models/anthropic/fable51Text";
import { ANTHROPIC_HAIKU55_TEXT } from "@splayflo/models/contracts/models/anthropic/haiku55Text";
import { ANTHROPIC_OPUS55_TEXT } from "@splayflo/models/contracts/models/anthropic/opus55Text";
import { ANTHROPIC_SONNET55_TEXT } from "@splayflo/models/contracts/models/anthropic/sonnet55Text";
import { OPENROUTER_LLAMA_NAMING } from "@splayflo/models/contracts/models/openrouter/llamaNaming";
import { OPENROUTER_LUNA_NAMING } from "@splayflo/models/contracts/models/openrouter/lunaNaming";
import { VERCEL_DEEPSEEK_FLASH_TEXT } from "@splayflo/models/contracts/models/vercel/deepseekFlashText";
import { VERCEL_GEMINI_TEXT } from "@splayflo/models/contracts/models/vercel/geminiText";
import { VERCEL_LLAMA_NAMING } from "@splayflo/models/contracts/models/vercel/llamaNaming";
import { VERCEL_LUNA_NAMING } from "@splayflo/models/contracts/models/vercel/lunaNaming";
import {
  VERCEL_SOL_CHAT,
  VERCEL_TERRA_CHAT,
} from "@splayflo/models/contracts/models/vercel/openAiChatText";
import { VERCEL_QWENFLASH_TEXT } from "@splayflo/models/contracts/models/vercel/qwenFlashText";

/** Claude on the direct Claude API, reviewed on 2026-10-16. */
export const CLAUDE_CONTRACTS_2026_10_16 = [
  ANTHROPIC_FABLE51_TEXT,
  ANTHROPIC_OPUS55_TEXT,
  ANTHROPIC_SONNET55_TEXT,
  ANTHROPIC_HAIKU55_TEXT,
];

/** Chat conversation models beyond Claude, reviewed on 2026-10-16. */
export const CHAT_CONTRACTS_2026_10_16 = [VERCEL_DEEPSEEK_FLASH_TEXT];

export const OPENAI_CHAT_CONTRACTS_2026_11_24 = [
  VERCEL_SOL_CHAT,
  VERCEL_TERRA_CHAT,
];

/** Image naming on GPT-6 Luna, which replaces the retired GPT-4.1 nano, reviewed on 2026-10-23. */
export const NAMING_CONTRACTS_2026_10_23 = [
  VERCEL_LUNA_NAMING,
  OPENROUTER_LUNA_NAMING,
];

/** Explicit records: importing candidates does not grant execution. */
export const TEXT_CONTRACTS = [
  VERCEL_GEMINI_TEXT,
  VERCEL_QWENFLASH_TEXT,
  VERCEL_LLAMA_NAMING,
  OPENROUTER_LLAMA_NAMING,
  ...NAMING_CONTRACTS_2026_10_23,
  ...CLAUDE_CONTRACTS_2026_10_16,
  ...CHAT_CONTRACTS_2026_10_16,
  ...OPENAI_CHAT_CONTRACTS_2026_11_24,
];
