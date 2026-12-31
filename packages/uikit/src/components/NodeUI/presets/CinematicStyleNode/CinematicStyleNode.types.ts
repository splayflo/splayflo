import type { ReactNode } from "react";
import type { NodeNamingProps, NodeState } from "@/components/NodeUI/Node";
import type { PickedColor } from "@/utils/color";

/** Grade: color only. Look: light, lens, texture and color together. */
export type CinematicStyleSet = "grade" | "look";

/** Where the palette comes from: a preset, or the wired picture. */
export type CinematicStyleSource = "preset" | "image";

export type CinematicStylePreset = {
  id: string;
  label: string;
  set: CinematicStyleSet;
  /** The preset's colors as `#RRGGBB`, shadow to highlight. */
  colors: readonly string[];
  /** What the preset sets that is not color (contrast, grain, light); sent
   *  after the palette and shown under the picker. Empty for none. */
  finish: string;
};

/** The wired picture as the card shows it. */
export type CinematicStyleImage = {
  /** A same-origin or `blob:` URL, so its pixels can be read; undefined
   *  until the picture is on this device. */
  src?: string;
  name?: string;
  width?: number;
  height?: number;
};

export type CinematicStyleNodeProps = {
  source: CinematicStyleSource;
  onSourceChange: (source: CinematicStyleSource) => void;

  presets: readonly CinematicStylePreset[];
  /** The chosen preset's id, or null for none. */
  presetId: string | null;
  /** The saved id names no preset in `presets`. */
  presetMissing?: boolean;
  onPresetChange: (presetId: string | null) => void;
  /** The preset side's colors: the preset's own, or the person's edit of them. */
  presetColors: readonly string[];
  /** The person changed the preset's colors. */
  presetEdited?: boolean;
  onPresetColorsChange: (colors: string[]) => void;

  /** The wired picture; undefined while the wire has none. */
  image?: CinematicStyleImage;
  /** Says why the picture is missing or out of date, in place of a picture or under it. */
  imageNotice?: string;
  /** The image side's colors and where on the picture each came from. */
  imagePoints: readonly PickedColor[];
  onImagePointsChange: (points: PickedColor[]) => void;

  restyle: boolean;
  onRestyleChange: (restyle: boolean) => void;

  /** React Flow handle ids, owned by the app. */
  handles: { image: string; style: string };
  imageWired?: boolean;
  styleWired?: boolean;
  state: NodeState;
  title?: string;
  naming?: NodeNamingProps;
  lifted?: boolean;
  headerActions?: ReactNode;
  className?: string;
};
