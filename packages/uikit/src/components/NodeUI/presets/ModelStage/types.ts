/** Where the camera stands for a model: the card's angle and lens (3D Model spec, "The stage"). */
export type ModelView = {
  /** Degrees around the model; 0 puts the camera on the file's +Z side. Any value. */
  azimuth: number;
  /** Degrees above the model, −85 to 85. */
  elevation: number;
  /** A 35 mm-equivalent focal length in millimeters, 18 to 135. */
  lens: number;
};

/** A model file the stage can load, as bytes on demand and the type they were stored under. */
export type ModelStageModel = {
  bytes: () => Promise<ArrayBuffer>;
  mediaType: string;
};

/** The light a model is shown under: a fixed rig, chosen in the live view. */
export type ModelLight = "studio" | "even" | "camera" | "sun" | "rim";

/** How the model's surface is drawn: as the file paints it, plain clay, or clay with the file's polygon edges. */
export type ModelShading = "textured" | "clay" | "wire";

/**
 * The light and the shading, drawn in the live view and into the View alike,
 * with Clay's two details: the cavity (ridges lighter, valleys darker) and
 * ambient occlusion (creases darker), each on or off.
 */
export type ModelLook = {
  light: ModelLight;
  shading: ModelShading;
  cavity: boolean;
  occlusion: boolean;
};

/**
 * Something about a model file that changes how it looks, said beside it so
 * an odd look reads as the file's, not a fault: no normals (drawn faceted);
 * in Wire, a file that holds only triangles (every glTF), or polygons that
 * did not line up with the triangles three made of them (drawn as triangles).
 */
export type ModelNote = "faceted" | "triangles" | "unmatched";

/** A box: in pixels of a picture, or as shares (0 to 1) of another box. */
export type ModelRect = {
  left: number;
  top: number;
  width: number;
  height: number;
};

/**
 * The live view's last frame, drawn without the floor: the whole frame (a 2D
 * copy of the canvas), the model cropped from it as the View is cropped (a
 * PNG data URL), and where that crop sits in the frame, in its pixels.
 */
export type ModelLastFrame = {
  frame: HTMLCanvasElement;
  picture: string;
  crop: ModelRect;
};

/**
 * A drawn View: the PNG, the notes about the file it was drawn from, and
 * where the picture was cut from the square frame it was drawn in (shares of
 * that frame), so the live view can open from it to the model's own place.
 */
export type ModelViewRender = {
  png: Blob;
  notes: readonly ModelNote[];
  crop: ModelRect;
};

/**
 * Where a picture of a model was cut from the frame it was drawn in: the
 * frame's width over its height, and the cut, as shares of the frame. The
 * live camera frames a model the same way at any shape (`viewCamera`), so
 * this says where the model will stand in the live view.
 */
export type ModelPictureFrame = { aspect: number; crop: ModelRect };

/**
 * A direction in a rig's space: from the model toward the light. In a rig that
 * turns with the camera, x is right, y up and z toward the viewer; in one
 * fixed to the model, the model's own axes.
 */
export type ModelRigDirection = readonly [x: number, y: number, z: number];

/** One directional light of a rig. */
export type ModelRigLight = {
  color: number;
  intensity: number;
  direction: ModelRigDirection;
};

/** A glowing panel on the wall of a light's room: a softbox, a strip, the sun. */
export type ModelEnvironmentPanel = {
  direction: ModelRigDirection;
  /** Its size on the room's wall, in the room's units (the wall is 10 away). */
  width: number;
  height: number;
  color: number;
  /** How bright it glows, as a multiple of `color`. */
  intensity: number;
};

/**
 * The room around the model that every surface sees and metal reflects: walls
 * shading from `sky` overhead through `horizon` to `ground` underfoot, all
 * times `walls`, and glowing panels on them.
 */
export type ModelEnvironment = {
  sky: number;
  horizon: number;
  ground: number;
  walls: number;
  panels: readonly ModelEnvironmentPanel[];
};

/**
 * A light: its room and its directional lights, which either turn with the
 * camera (`space: "camera"`, so every side you look at is lit as the front
 * is) or stay fixed to the model (`"model"`: the sun stays overhead).
 */
export type ModelLightRig = {
  space: "camera" | "model";
  environment: ModelEnvironment;
  lights: readonly ModelRigLight[];
};
