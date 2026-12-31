/** Why an item handed to the importer did not become a node. */
export type MediaRejectionReason =
  | "unsupported-type"
  | "too-large"
  | "text-too-large"
  | "directory";

/** One refused item. Carries a name, not a File: a directory has no File. */
export type RejectedFile = {
  name: string;
  reason: MediaRejectionReason;
};

/** What an accepted file becomes: a media node, a text editor or a 3D Object. */
export type ImportedFileKind = "media" | "text" | "model";

export type ScreenedMedia = {
  accepted: File[];
  /** Parallel to `accepted`. */
  kinds: ImportedFileKind[];
  rejected: RejectedFile[];
};
