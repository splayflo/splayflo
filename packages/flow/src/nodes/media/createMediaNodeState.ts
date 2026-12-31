import type { MediaRef } from "@/assets/types";

export type MediaNodeState = {
  kind: "media";
  name: string;
  nameCleared: boolean;
  helpText: string;
  media: MediaRef | null;
};

export function createMediaNodeState(): MediaNodeState {
  return {
    kind: "media",
    name: "",
    nameCleared: false,
    helpText:
      "Pick, drop, or paste an image, audio, or video file; outputs it downstream.",
    media: null,
  };
}
