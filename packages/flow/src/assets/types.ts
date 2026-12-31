export type MediaKind = "image" | "audio" | "video" | "model";

/** The kinds a person can import onto the canvas: everything but a model file. */
export type ImportableMediaKind = Exclude<MediaKind, "model">;

/** Fields every stored asset carries, regardless of kind. */
type MediaRefBase = {
  /** SHA-256 hex of the blob bytes — the key in the asset store. */
  assetId: string;
  mime: string;
  /** Bytes, post-normalization. */
  size: number;
  name: string;
};

/** Reference to a stored binary asset. This is what persists in node data and travels on sockets — never the blob itself. */
export type MediaRef =
  | (MediaRefBase & { kind: "image"; width: number; height: number })
  | (MediaRefBase & { kind: "audio"; durationMs: number })
  /** A 3D model file (GLB or FBX): stored and run, never imported. */
  | (MediaRefBase & { kind: "model" })
  | (MediaRefBase & {
      kind: "video";
      width: number;
      height: number;
      durationMs: number;
    });
