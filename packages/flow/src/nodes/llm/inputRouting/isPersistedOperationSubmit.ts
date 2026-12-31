import {
  isSubmissionManifest,
  MODEL3D_CREATION_REVISION,
} from "@splayflo/wire";
import { isMediaRef } from "@/assets/isMediaRef";
import { isRecord } from "@/utils/isRecord";
import type { PersistedOperationSubmit } from "./types";

export function isPersistedOperationSubmit(
  value: unknown
): value is PersistedOperationSubmit {
  if (
    !(
      isRecord(value) &&
      value.version === 2 &&
      isSubmissionManifest(value.manifest) &&
      (value.manifest.outputModality === "image" ||
        value.manifest.outputModality === "video" ||
        value.manifest.outputModality === "audio" ||
        value.manifest.outputModality === "model") &&
      (value.model3dCreationRevision === undefined ||
        (value.manifest.outputModality === "model" &&
          value.model3dCreationRevision === MODEL3D_CREATION_REVISION)) &&
      Array.isArray(value.assets) &&
      value.assets.every(
        (asset: unknown, index: number) =>
          isRecord(asset) &&
          asset.fileIndex === index &&
          isMediaRef(asset.ref) &&
          (asset.ref.kind === "image" || asset.ref.kind === "video")
      )
    )
  ) {
    return false;
  }
  const kinds = value.assets.map((asset: unknown) =>
    isRecord(asset) && isMediaRef(asset.ref) ? asset.ref.kind : undefined
  );
  return value.manifest.inputs.every(
    (input) =>
      (input.kind !== "image" && input.kind !== "video") ||
      kinds[input.fileIndex] === input.kind
  );
}
