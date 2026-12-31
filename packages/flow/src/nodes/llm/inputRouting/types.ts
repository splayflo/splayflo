import type { InventoryConnection } from "@splayflo/models/contracts/types";
import type {
  MODEL3D_CREATION_REVISION,
  SubmissionManifest,
} from "@splayflo/wire";
import type { MediaRef } from "@/assets/types";

export type InputInventory = {
  connections: readonly InventoryConnection[];
  images: ReadonlyMap<string, MediaRef>;
  videos: ReadonlyMap<string, MediaRef>;
};
export type PersistedOperationSubmit = {
  version: 2;
  manifest: SubmissionManifest;
  model3dCreationRevision?: typeof MODEL3D_CREATION_REVISION;
  assets: readonly { fileIndex: number; ref: MediaRef }[];
};
export type SettingIntent = {
  version: 1;
  explicitKeys: {
    text: readonly string[];
    image: readonly string[];
    video: readonly string[];
    audio?: readonly string[];
  };
};
