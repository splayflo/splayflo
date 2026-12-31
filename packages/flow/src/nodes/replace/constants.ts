export const REPLACE_KIND = "replace";
export const REPLACE_IMAGE_KIND = "image";
export const REPLACE_ROLES = {
  source: "sourceImage",
  reference: "references",
  exclude: "excluded",
} satisfies Record<string, "sourceImage" | "references" | "excluded">;
export const REPLACE_INTENTS = {
  automatic: "automatic",
  explicit: "explicit",
  excluded: "excluded",
} satisfies Record<string, "automatic" | "explicit" | "excluded">;
export const REPLACE_KEYS = ["setup", "modelRef", "resolution"];
export const REPLACE_OWNER = "owner";
export const REPLACE_KNOWN = "known";
export const REPLACE_ROLE_CHOICES = [
  { label: "Automatic", intent: { kind: "automatic" } },
  { label: "Source", intent: { kind: "explicit", role: "sourceImage" } },
  { label: "Reference", intent: { kind: "explicit", role: "references" } },
  { label: "Exclude", intent: { kind: "excluded" } },
] satisfies readonly {
  label: string;
  intent: import("@splayflo/models/contracts/types").InputIntent;
}[];
export const REPLACE_STREAM_TEXT = "text";
export const REPLACE_STREAM_ERROR = "error";
export const REPLACE_FIND_PROMPT = `Find objects for image replacement.
Inspect the supplied source image. Return prominent visible objects and distinct object parts as candidate selections, including partially occluded objects when their visible bounds are clear. Describe visible state in each label (for example, closed laptop). Do not invent hidden objects. Use American English.
Return only a JSON object with a "boxes" array. Each entry must have a short "label" string and a "box_2d" array in the order [xmin, ymin, xmax, ymax]. X is horizontal from the left of the image, and Y is vertical from the top of the image. Normalize each coordinate to 0–1000 independently for the image width and height. The top-left corner is [0, 0] and the bottom-right corner is [1000, 1000]. Use tight bounds, positive width and height, and no coordinates outside the image. Do not return masks, prose, or Markdown fences.`;
export const REPLACE_SETTING_STRING = "string";
export const REPLACE_SETTING_EXPLICIT = "explicit";
export const REPLACE_SETTING_VALUE = "value";

export const REPLACE_MUSE_MODEL = "fal:meta/muse-image";
export const REPLACE_MUSE_SIZE_NOTICE =
  "Muse renders about 2.5 megapixels. The provider chooses output dimensions; no resolution control is available.";
