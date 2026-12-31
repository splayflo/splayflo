/** One line of help under a contract setting's control, by setting key. */
export const SETTING_HINTS: Readonly<Record<string, string>> = {
  promptExpansionMode:
    "Disabled keeps your prompt unchanged. Balanced expands it quickly; Quality spends more time rewriting it.",
  effort:
    "How much the model thinks before it answers. Higher costs more and takes longer.",
  framesBetween:
    "From 24 fps: ×2 is 48, ×3 is 72, ×4 is 96, ×5 is 120 fps. Only ×5 (120 fps) plays evenly on both 60 Hz and 120 Hz screens; the others can stutter slightly.",
};

/**
 * The order string-list setting values are shown in, weakest to strongest.
 * Contracts store their value lists sorted alphabetically (for a stable
 * fingerprint), which would show Effort as high, low, max, medium, xhigh.
 * A value not listed here follows these, in the order the contract gives it.
 */
export const STRING_SETTING_DISPLAY_ORDER: readonly string[] = [
  "low",
  "medium",
  "high",
  "xhigh",
  "max",
];

export const IMAGE_QUALITY_SETTING_KEY = "quality";
export const IMAGE_MODALITY = "image";
export const AUTO_QUALITY = "auto";

export const PROMPT_EXPANSION_DISPLAY_ORDER: readonly string[] = [
  "disabled",
  "balanced",
  "quality",
];
