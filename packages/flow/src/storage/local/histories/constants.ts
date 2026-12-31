export const FLOW_LLM_HISTORY_DB_NAME = "splayflo-llm-history";
export const FLOW_LLM_HISTORY_STORE_NAME = "histories";
export const FLOW_TEXT_EDITOR_HISTORY_DB_NAME = "splayflo-text-editor-history";
export const FLOW_TEXT_EDITOR_HISTORY_STORE_NAME = "histories";
export const FLOW_CHAT_HISTORY_DB_NAME = "splayflo-chat-history";
export const FLOW_CHAT_HISTORY_STORE_NAME = "histories";

/** Why a stored history value could not be read (`describeUnreadableHistory`). */
export const UNREADABLE_NOT_A_RECORD = "the stored value is not a record";
export const UNREADABLE_OTHER_OWNER = "the record names another canvas or node";
export const UNREADABLE_NO_GENERATION =
  "a version has no generation record (saved before 2026-09-18)";
export const UNREADABLE_INVALID = "the record failed validation";
