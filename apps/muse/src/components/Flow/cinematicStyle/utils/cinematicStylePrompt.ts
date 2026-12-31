import type { CinematicStyleSet } from "@splayflo/uikit";
import { CINEMATIC_STYLE_WORDING } from "../constants";
import { cinematicStylePaletteSentence } from "./cinematicStylePaletteSentence";

/**
 * The Style text (spec 2026-10-15, "The Style text"): the Restyle sentence,
 * the palette, the preset's finish line, each left out when empty. The
 * Restyle sentence needs a palette to point at, so it goes with it.
 */
export function cinematicStylePrompt({
  colors,
  finish,
  set,
  restyle,
}: {
  colors: readonly string[];
  finish: string;
  set: CinematicStyleSet;
  restyle: boolean;
}): string {
  const palette = cinematicStylePaletteSentence(colors);
  return [
    restyle && palette !== "" ? CINEMATIC_STYLE_WORDING.restyle[set] : "",
    palette,
    finish,
  ]
    .filter((sentence) => sentence !== "")
    .join(" ");
}
