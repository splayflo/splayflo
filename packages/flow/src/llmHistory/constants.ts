import { SYNC_HISTORY_MAX_VERSIONS } from "@splayflo/sync";
import { GENERATION_SETTING_TYPES as WIRE_GENERATION_SETTING_TYPES } from "@splayflo/wire";
import type {
  LlmAudioSettings,
  LlmImageSettings,
  LlmTextSettings,
  LlmVideoSettings,
} from "@/nodes/llm/types";

export const FLOW_LLM_HISTORY_SCHEMA_VERSION = 1;
export const FLOW_LLM_HISTORY_LIMIT = SYNC_HISTORY_MAX_VERSIONS;

type SettingType<T> = T extends boolean
  ? "boolean"
  : T extends number
    ? "number"
    : "string";
type SettingTypes<T> = { [Key in keyof T]-?: SettingType<NonNullable<T[Key]>> };

export const GENERATION_SETTING_TYPES =
  WIRE_GENERATION_SETTING_TYPES satisfies {
    audio: SettingTypes<LlmAudioSettings>;
    image: SettingTypes<LlmImageSettings>;
    model: Record<string, never>;
    text: SettingTypes<LlmTextSettings>;
    video: SettingTypes<LlmVideoSettings>;
  };
