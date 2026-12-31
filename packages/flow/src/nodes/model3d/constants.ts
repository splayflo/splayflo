import { MESHY_T25_MODEL } from "@splayflo/models/contracts/models/fal/meshyT25";

/** The node kind; both contracts name it as their node. */
export const MODEL3D_KIND = "model3d";
export const MODEL3D_PROMPT_IN = "model3d-prompt";

export const MODEL3D_MODEL_REFS = {
  sam: "fal:fal-ai/sam-3/3d-objects",
  tripo: "fal:tripo3d/p2/image-to-3d",
  meshy: MESHY_T25_MODEL,
} as const;

/** The one operation both records declare. */
export const MODEL3D_OPERATION_ID = "model-from-image";

/** fal's `face_limit` range, and the lower cap fal enforces with quads (run 01a16eae answered 422). */
export const MODEL3D_FACE_LIMITS = {
  min: 48,
  max: 50_000,
  quadsMax: 25_000,
} as const;

/** fal requires this version for the Fast texture. */
export const TRIPO_FAST_TEXTURE_VERSION = "v3.5-20260815";

/** fal's defaults for what the card leaves unset (captured schema, 2026-10-25). */
export const TRIPO_DEFAULTS = {
  pbr: true,
  delight: true,
  autoSize: false,
  uvMap: true,
} as const;

const PRICES_TEXT =
  "Pricing capture from 2026-10-25 (fal's price text for tripo3d/p2/image-to-3d)";

/** USD per run, each with where it was read and when. */
export const MODEL3D_RATES = {
  sam: {
    usd: 0.02,
    source:
      'fal.ai/models/fal-ai/sam-3/3d-objects: "$0.02 per generation"; its pricing API says "units" without defining one',
    readOn: "2026-10-25",
  },
  meshyUntextured: {
    usd: 0.2,
    source: "fal.ai/models/meshy/t2.5/image-to-3d",
    readOn: "2026-11-30",
  },
  meshyTextured: {
    usd: 0.6,
    source: "fal.ai/models/meshy/t2.5/image-to-3d",
    readOn: "2026-11-30",
  },
  tripoUntextured: { usd: 1, source: PRICES_TEXT, readOn: "2026-10-25" },
  tripoFastOrStandard: { usd: 1.1, source: PRICES_TEXT, readOn: "2026-10-25" },
  tripoDetailed: { usd: 1.2, source: PRICES_TEXT, readOn: "2026-10-25" },
  tripoExtreme: { usd: 1.3, source: PRICES_TEXT, readOn: "2026-10-25" },
} satisfies Record<string, { usd: number; source: string; readOn: string }>;

/** Every word the node writes (spec, Global Constraints of the plan). */
export const MODEL3D_MESSAGES = {
  title: "3D Model",
  pictureSocket: "Picture",
  output: "Model",
  displayWord: "3D model",
  samPickerRow: "SAM 3D Objects · $0.02",
  tripoPickerRow: "Tripo P2 · from $1.00",
  meshyPickerRow: "Meshy T2.5 · from $0.20",
  objectLabel: "What to cut out",
  objectRequired: "Say what to cut out of the picture",
  promptMissing: "The source prompt is not ready yet.",
  multiplePrompts: "Connect only one text output to What to cut out.",
  quadsLimit: "Quads allow up to 25,000 faces",
  facesRule: "Faces must be a whole number from 48 to 50,000",
  multiplePictures: "Connect only one image to Picture.",
  collection: "Wire one picture, not a collection",
  noMatch: "Nothing in the picture matched the object",
  noFile: "fal returned no model file",
  downloadGlb: "Download GLB",
  downloadFbx: "Download FBX",
  samCostNote: "per run with one object found",
  sourceMissing: "The source picture is not ready yet.",
  notInCatalog: "This server does not offer this model.",
  smallPicture: "SAM works best from 512 px on the short side",
} as const;

/** SAM's published floor: fal's developer guide asks for 512 px on the short side. */
export const SAM_MIN_SHORT_SIDE_PX = 512;
