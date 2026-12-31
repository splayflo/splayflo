import {
  LLM_DATA_HANDLE,
  LLM_MODEL_HANDLE,
  LLM_OUT_HANDLE,
  LLM_SYSTEM_HANDLE,
  LLM_USER_HANDLE,
  MUSE_TEXT_INPUT_DATATYPES,
  MUSE_TEXT_OUTPUT_DATATYPES,
  MUSE_TEXT_SINGLE_INPUT_HANDLES,
  TEXT_EDITOR_IMPORT_HANDLE,
  TEXT_EDITOR_OUT_HANDLE,
} from "@splayflo/wire";

type InputHandle = keyof typeof MUSE_TEXT_INPUT_DATATYPES;
type OutputHandle = keyof typeof MUSE_TEXT_OUTPUT_DATATYPES;

const labels = {
  [LLM_DATA_HANDLE]: "Inputs",
  [LLM_SYSTEM_HANDLE]: "Context",
  [LLM_USER_HANDLE]: "User",
  [LLM_MODEL_HANDLE]: "Model",
  [TEXT_EDITOR_IMPORT_HANDLE]: "Import",
} satisfies Record<InputHandle, string>;

const inputHandles: Record<string, readonly InputHandle[]> = {
  textEditor: [TEXT_EDITOR_IMPORT_HANDLE],
  llmText: [
    LLM_DATA_HANDLE,
    LLM_SYSTEM_HANDLE,
    LLM_USER_HANDLE,
    LLM_MODEL_HANDLE,
  ],
};

const outputHandles: Record<string, { handle: OutputHandle; label: string }[]> =
  {
    textEditor: [{ handle: TEXT_EDITOR_OUT_HANDLE, label: "Text" }],
    llmText: [{ handle: LLM_OUT_HANDLE, label: "Result" }],
  };

export function editableAgentWire(
  sourceKind: unknown,
  sourceHandle: unknown,
  targetKind: unknown,
  targetHandle: unknown
): boolean {
  if (
    sourceKind !== "textEditor" ||
    sourceHandle !== TEXT_EDITOR_OUT_HANDLE ||
    targetKind !== "llmText" ||
    (targetHandle !== LLM_DATA_HANDLE &&
      targetHandle !== LLM_SYSTEM_HANDLE &&
      targetHandle !== LLM_USER_HANDLE)
  ) {
    return false;
  }
  const accepts: readonly string[] = MUSE_TEXT_INPUT_DATATYPES[targetHandle];
  return accepts.includes(MUSE_TEXT_OUTPUT_DATATYPES[sourceHandle]);
}

export function textInputs(kind: string) {
  return (inputHandles[kind] ?? []).map((handle) => ({
    handle,
    label: labels[handle],
    cardinality: MUSE_TEXT_SINGLE_INPUT_HANDLES.has(handle) ? "one" : "many",
    accepts: MUSE_TEXT_INPUT_DATATYPES[handle],
    editable: editableAgentWire(
      "textEditor",
      TEXT_EDITOR_OUT_HANDLE,
      kind,
      handle
    ),
  }));
}

export function textOutputs(kind: string) {
  return (outputHandles[kind] ?? []).map(({ handle, label }) => ({
    handle,
    label,
    datatype: MUSE_TEXT_OUTPUT_DATATYPES[handle],
    editable: kind === "textEditor",
  }));
}
