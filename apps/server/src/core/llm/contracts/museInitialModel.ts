import {
  contractNodeKind,
  DEFAULT_AUDIO_MODEL_ID,
  DEFAULT_IMAGE_MODEL_ID,
  DEFAULT_MODEL_ID,
  DEFAULT_VIDEO_MODEL_ID,
  parseModelRef,
  REVIEWED_CONTRACTS,
} from "@splayflo/models";
import { KIE_GROK_VIDEO_CONTRACT } from "@splayflo/models/contracts/models/kie/grokImagineVideo15";
import { KIE_NANO_BANANA_21_CONTRACT } from "@splayflo/models/contracts/models/kie/nanoBanana21";
import { SUNO_SOUNDS_MODEL_REF } from "@splayflo/models/contracts/models/kie/sunoAudio";
import { projectApprovedRecord } from "@splayflo/models/contracts/projectApprovedRecord";
import { isHostConfigured } from "@/core/llm/isHostConfigured";
import { creationProviderId } from "@/core/llm/provider";

const settings = {
  text: "MUSE_TEXT_MODEL",
  chat: "MUSE_CHAT_MODEL",
  image: "MUSE_IMAGE_MODEL",
  video: "MUSE_VIDEO_MODEL",
  audio: "MUSE_SOUND_MODEL",
};

type Task = keyof typeof settings;

export function prefersKieMedia() {
  const provider = creationProviderId();
  return (
    provider === "kie" ||
    provider === "mock" ||
    (provider !== "fal" && isHostConfigured("kie"))
  );
}

function initialTextModel() {
  const provider = creationProviderId();
  if (provider === "mock") {
    return DEFAULT_MODEL_ID;
  }
  if (
    provider === "openrouter" ||
    (!isHostConfigured("vercel") && isHostConfigured("openrouter"))
  ) {
    return "openrouter:openai/gpt-6-luna";
  }
  return DEFAULT_MODEL_ID;
}

function compatible(task: Task, ref: string) {
  const record = REVIEWED_CONTRACTS.find((row) => row.modelRef === ref);
  const model = record && projectApprovedRecord(record);
  const output = task === "chat" ? "text" : task;
  const policy = model?.selectionPolicy.outputs.find(
    (row) => row.modality === output
  );
  const op = model?.operations.find(
    (row) => row.operationId === policy?.defaultOperationId
  );
  // New cards must be editable in Muse's model picker.
  if (
    parseModelRef(ref)?.host === "anthropic" ||
    (task !== "chat" && contractNodeKind(ref) !== undefined) ||
    !op ||
    op.output.datatype !== output
  ) {
    return false;
  }
  switch (task) {
    case "chat":
      return (
        op.textPolicy.kind === "messages" &&
        op.textPolicy.context === "system-message" &&
        op.textPolicy.conversation !== undefined
      );
    case "text":
      return op.textPolicy.kind === "messages";
    case "image":
      return (
        op.operationId === "image-generation" ||
        (op.operationId === "image-references" &&
          op.inputs.references?.minCount === 0)
      );
    case "video":
      return op.operationId === "video-generation";
    case "audio":
      return op.operationId === "sound-effects";
    default:
      return false;
  }
}

/** Only for new cards. Never used when dispatching, retrying or reading saved work. */
export function museInitialModel(task: Task): string {
  const key = settings[task];
  const override = process.env[key];
  if (override !== undefined) {
    if (!compatible(task, override)) {
      throw new Error(
        `${key} must name a reviewed ${task} model compatible with a new card. Use the full host:model ID or unset the variable.`
      );
    }
    return override;
  }
  const kie = prefersKieMedia();
  const defaults = {
    text: initialTextModel(),
    chat: "vercel:openai/gpt-6.2-sol",
    image: kie ? KIE_NANO_BANANA_21_CONTRACT.modelRef : DEFAULT_IMAGE_MODEL_ID,
    video: kie ? KIE_GROK_VIDEO_CONTRACT.modelRef : DEFAULT_VIDEO_MODEL_ID,
    audio: kie ? SUNO_SOUNDS_MODEL_REF : DEFAULT_AUDIO_MODEL_ID,
  };
  return defaults[task];
}

/** Fail before accepting work instead of silently substituting another provider. */
export function validateMuseInitialModels() {
  for (const task of [
    "text",
    "chat",
    "image",
    "video",
    "audio",
  ] satisfies Task[]) {
    museInitialModel(task);
  }
}
