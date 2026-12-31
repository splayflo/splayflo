import type { MediaRef } from "@/assets/types";

export type ImageNodeState = {
  kind: "image";
  name: string;
  nameCleared: boolean;
  helpText: string;
  media: MediaRef | null;
};

export function createImageNodeState(): ImageNodeState {
  return {
    kind: "image",
    name: "",
    nameCleared: false,
    helpText: "Pick, drop, or paste an image; outputs it for downstream nodes.",
    media: null,
  };
}
