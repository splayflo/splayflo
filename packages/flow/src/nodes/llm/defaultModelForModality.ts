import {
  DEFAULT_AUDIO_MODEL_ID,
  DEFAULT_IMAGE_MODEL_ID,
  DEFAULT_MODEL_ID,
  DEFAULT_VIDEO_MODEL_ID,
} from "@splayflo/models";

import { $modelCatalog } from "@/stores/modelCatalog";

const DEFAULT_MODEL_BY_MODALITY = {
  text: DEFAULT_MODEL_ID,
  image: DEFAULT_IMAGE_MODEL_ID,
  video: DEFAULT_VIDEO_MODEL_ID,
  audio: DEFAULT_AUDIO_MODEL_ID,
} satisfies Record<"text" | "image" | "video" | "audio", string>;

export function defaultModelForModality(
  modality: "text" | "image" | "video" | "audio"
): string {
  return (
    $modelCatalog.get().access?.initialModels?.[modality] ??
    DEFAULT_MODEL_BY_MODALITY[modality]
  );
}
