/** Fixed implemented descriptor versions. Discovery cannot expand these. */
export const SUPPORTED_STRATEGY_VERSIONS = {
  "message-content": [1],
  "text-prompt": [1],
  "reference-images": [1],
  "reference-video": [1],
  "boundary-frames": [1],
  "camera-motion": [1],
  keyframes: [1],
  "single-image": [1],
  "single-video": [1],
} satisfies Record<string, readonly number[]>;
export const SUPPORTED_CODEC_VERSIONS = {
  "fal-json": [1],
  "kie-image-json": [1],
  "kie-video-json": [1],
  "kie-suno-audio-json": [1],
  "openrouter-image-json": [1],
  "ai-sdk-messages": [1],
  "ai-sdk-image": [1],
  "ai-sdk-video": [1],
} satisfies Record<string, readonly number[]>;
export const SUPPORTED_DECODER_VERSIONS = {
  "single-image-url": [1],
  "kie-image-url": [1],
  "mask-candidates": [1],
  "sdk-text": [1],
  "openrouter-image-base64": [1],
  "video-url": [1],
  "audio-url": [1],
  "kie-suno-tracks": [1],
  "sdk-image": [1],
  "model-file": [1],
} satisfies Record<string, readonly number[]>;
export const IMAGE_ROLES = [
  "sourceImage",
  "references",
  "firstFrame",
  "lastFrame",
  "messageImages",
  "keyframes",
] satisfies readonly import("./types").ImageRole[];

/** The frame rate fal's keyframes endpoint counts its frame indexes in. */
export const KEYFRAME_FRAMES_PER_SECOND = 24;
