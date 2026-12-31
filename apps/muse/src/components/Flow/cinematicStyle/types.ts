import type { CinematicStyleSource, PickedColor } from "@splayflo/uikit";

/** What the person sets on the card; every key is undoable and synced. */
export type CinematicStyleSettings = {
  source: CinematicStyleSource;
  presetId: string | null;
  /** The person's edit of the preset's colors; null keeps the preset's own. */
  presetColors: string[] | null;
  /** Colors picked from the picture, with where each came from. */
  imagePoints: PickedColor[];
  /** The picture the points were picked from. */
  imageAssetId: string | null;
  restyle: boolean;
};
