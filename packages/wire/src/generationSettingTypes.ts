/** The known Flow draft keys. Unknown display settings may carry JSON scalars. */
export const GENERATION_SETTING_TYPES = {
  text: {
    temperature: "number",
    topP: "number",
    frequencyPenalty: "number",
    presencePenalty: "number",
    effort: "string",
  },
  image: {
    aspectRatio: "string",
    background: "string",
    imageSize: "string",
    imageResolution: "string",
    quality: "string",
    outputFormat: "string",
    expandPrompt: "boolean",
    seed: "number",
  },
  video: {
    duration: "number",
    resolution: "string",
    aspectRatio: "string",
    generateAudio: "boolean",
    promptExpansionMode: "string",
    framesBetween: "number",
    loop: "boolean",
    seed: "number",
  },
  model: {},
  audio: {
    duration: "number",
    promptInfluence: "number",
    loop: "boolean",
    title: "string",
    instrumental: "boolean",
    lyrics: "string",
  },
} satisfies Record<string, Record<string, "string" | "number" | "boolean">>;
