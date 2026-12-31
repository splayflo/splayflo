export function createMuseGenerateTextState(modelRef: string) {
  return {
    kind: "llmText",
    name: "",
    nameCleared: false,
    helpText: "Generate text.",
    modelRef,
    systemPrompt: "",
    userPrompt: "",
    settings: {},
    settingsOpen: false,
    runId: 0,
    runCount: 1,
    media: null,
    jobIds: [],
  };
}
