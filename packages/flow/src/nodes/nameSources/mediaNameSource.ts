import { toMediaRef } from "@/assets/toMediaRef";
import { fileNameToNodeName } from "@/naming/fileNameToNodeName";
import type { NameSourceFn } from "./types";

export const mediaNameSource: NameSourceFn = (node) => {
  const media = toMediaRef(node.data.media);
  if (!media) {
    return null;
  }
  // A name the person gave the file wins, for every kind: a prepared set
  // (`roll-a-tower-well`, `roll-b-cockpit`) carries an order the pixels
  // cannot. Only an image whose name says nothing is named from its pixels.
  if (fileNameToNodeName(media.name) !== null) {
    return { fileName: media.name };
  }
  return media.kind === "image" ? { imageAssetId: media.assetId } : null;
};
