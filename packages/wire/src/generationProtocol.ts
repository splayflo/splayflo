export const MUSE_CHAT_TURN_HEADER = "X-Splayflo-Chat-Turn";
export const MUSE_CHAT_CANVAS_HEADER = "X-Splayflo-Chat-Canvas";
export const MUSE_CHAT_OBSERVED_HEADER = "X-Splayflo-Chat-Observed";
export const MUSE_CHAT_MESSAGE_HEADER = "X-Splayflo-Chat-Message";
export const MUSE_PROTOCOL_HEADER = "X-Splayflo-Muse-Protocol";
export const MUSE_GENERATION_STORE_HEADER = "X-Splayflo-Muse-Store";
export const GENERATION_OUTBOX_HEADER = "X-Splayflo-Generation-Outbox";
export const SUNO_AUDIO_HEADER = "X-Splayflo-Suno-Audio";
export const SUNO_AUDIO_CAPABILITY = "suno-audio-v1";
export const GENERATION_OUTBOX_CAPABILITY = "protected-v1";
export const GENERATION_BRIDGE_PROTOCOL = 0;
export const GENERATION_PROTOCOL = 1;
export const GENERATION_MAX_CHILDREN = 8;
/** Up to one retained node history of explicitly planned image or video jobs. */
export const GENERATION_MAX_SEQUENCE_CHILDREN = 50;
export const GENERATION_PATH = "/api/muse/generations";

export const GENERATION_OPERATION_IDS = {
  submit: "museGenerationSubmit",
  read: "museGenerationRead",
  stop: "museGenerationStop",
  action: "museGenerationAction",
  text: "museGenerationText",
  attention: "museGenerationAttention",
} satisfies Record<string, string>;
