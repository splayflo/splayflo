export type Model3dTexture =
  | "none"
  | "fast"
  | "standard"
  | "detailed"
  | "extreme";
export type Model3dAxis = "+x" | "-x" | "+y" | "-y";

/** Every setting either model shows, whichever is picked: the card keeps one object. */
export type Model3dSettingsValues = {
  /** SAM: what to cut out of the picture. */
  object: string;
  /** SAM: bake a texture instead of colors per vertex. */
  textured: boolean;
  /** Tripo: the mesh's faces. */
  mesh: "quads" | "triangles";
  /** Tripo: the face limit; null for adaptive. */
  faces: number | null;
  texture: Model3dTexture;
  pbr: boolean;
  /** Remove baked light. */
  delight: boolean;
  /** Real-world size. */
  autoSize: boolean;
  forwardAxis: Model3dAxis | null;
  uvMap: boolean;
} & Partial<MeshySettingsValues>;

export type MeshyTextureModel =
  | "default"
  | "meshy-7"
  | "meshy-n1"
  | "meshy-6-lite";

export type MeshySettingsValues = {
  /** An invalid authored entry stays visible while Run is disabled. */
  targetPolycount: number | string;
  shouldTexture: boolean;
  textureModel: MeshyTextureModel;
  texturePrompt: string;
  poseMode: "" | "a-pose" | "t-pose";
};
