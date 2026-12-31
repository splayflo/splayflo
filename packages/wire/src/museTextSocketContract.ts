export const TEXT_EDITOR_IMPORT_HANDLE = "text-editor-import";
export const TEXT_EDITOR_OUT_HANDLE = "text-editor-out";
export const LLM_DATA_HANDLE = "llm-data";
export const LLM_SYSTEM_HANDLE = "llm-system";
export const LLM_USER_HANDLE = "llm-user";
export const LLM_MODEL_HANDLE = "llm-model";
export const LLM_OUT_HANDLE = "llm-out";

export const MUSE_TEXT_INPUT_DATATYPES = {
  [LLM_MODEL_HANDLE]: ["model"],
  [LLM_SYSTEM_HANDLE]: ["markdown"],
  [LLM_USER_HANDLE]: ["markdown"],
  [LLM_DATA_HANDLE]: ["markdown", "image", "cameraPath", "video"],
  [TEXT_EDITOR_IMPORT_HANDLE]: ["markdown"],
} satisfies Record<string, readonly string[]>;

export const MUSE_TEXT_OUTPUT_DATATYPES = {
  [TEXT_EDITOR_OUT_HANDLE]: "markdown",
  [LLM_OUT_HANDLE]: "markdown",
};

export const MUSE_TEXT_SINGLE_INPUT_HANDLES: ReadonlySet<string> = new Set([
  LLM_MODEL_HANDLE,
  LLM_SYSTEM_HANDLE,
  LLM_USER_HANDLE,
  TEXT_EDITOR_IMPORT_HANDLE,
]);

export const MUSE_TEXT_GROUP_EXCLUDED_HANDLES = [
  LLM_SYSTEM_HANDLE,
  LLM_USER_HANDLE,
  LLM_MODEL_HANDLE,
];

export const MUSE_TEXT_PROMPT_FIELDS = {
  context: { key: "systemPrompt", handle: LLM_SYSTEM_HANDLE, label: "Context" },
  user: { key: "userPrompt", handle: LLM_USER_HANDLE, label: "User" },
};
