import type { CinematicStylePreset, NodeState } from "@splayflo/uikit";
import { CINEMATIC_STYLE_PRESETS } from "../constants";
import type { CinematicStyleSettings } from "../types";
import { cinematicStyleNodeState } from "./cinematicStyleNodeState";
import { cinematicStylePrompt } from "./cinematicStylePrompt";
import { findCinematicStylePreset } from "./findCinematicStylePreset";
import { readCinematicStyleSettings } from "./readCinematicStyleSettings";

export type CinematicStyleDerived = {
  settings: CinematicStyleSettings;
  preset: CinematicStylePreset | undefined;
  presetMissing: boolean;
  /** The preset side's list: the person's edit, or the preset's own colors. */
  presetColors: readonly string[];
  presetEdited: boolean;
  /** The image side's points came from a picture other than the wired one. */
  imageStale: boolean;
  value: string;
  state: NodeState;
};

const sameColors = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((color, index) => color === b[index]);

/** Everything the node shows and publishes, from its data and the wired
 *  picture's asset id. The card, the effect and the runner read this one result. */
export function deriveCinematicStyle(args: {
  data: Record<string, unknown>;
  imageAssetId?: string;
  presets?: readonly CinematicStylePreset[];
}): CinematicStyleDerived {
  const settings = readCinematicStyleSettings(args.data);
  const preset = findCinematicStylePreset(
    settings.presetId,
    args.presets ?? CINEMATIC_STYLE_PRESETS
  );
  const ownColors = preset?.colors ?? [];
  const presetColors = settings.presetColors ?? ownColors;
  const fromImage = settings.source === "image";
  const value = cinematicStylePrompt({
    colors: fromImage
      ? settings.imagePoints.map((point) => point.hex)
      : presetColors,
    finish: fromImage ? "" : (preset?.finish ?? ""),
    set: fromImage ? "grade" : (preset?.set ?? "grade"),
    restyle: settings.restyle,
  });
  return {
    settings,
    preset,
    presetMissing: settings.presetId !== null && preset === undefined,
    presetColors,
    presetEdited:
      settings.presetColors !== null &&
      !sameColors(settings.presetColors, ownColors),
    imageStale:
      settings.imagePoints.length > 0 &&
      args.imageAssetId !== undefined &&
      settings.imageAssetId !== args.imageAssetId,
    value,
    state: cinematicStyleNodeState(value),
  };
}
