import type { SegmentedControlItem } from "@/components/SegmentedControl";
import type {
  CinematicStyleSet,
  CinematicStyleSource,
} from "./CinematicStyleNode.types";

/** The picker's value for the None tile; no preset id may take it. */
export const CINEMATIC_STYLE_NONE = "none";

export const CINEMATIC_STYLE_SET_OPTIONS = [
  { value: "grade", label: "Grades" },
  { value: "look", label: "Looks" },
] satisfies readonly (SegmentedControlItem & { value: CinematicStyleSet })[];

export const CINEMATIC_STYLE_SET_LABELS = {
  grade: "Grade",
  look: "Look",
} satisfies Record<CinematicStyleSet, string>;

export const CINEMATIC_STYLE_SOURCE_OPTIONS = [
  { value: "preset", label: "Preset" },
  { value: "image", label: "Image" },
] satisfies readonly (SegmentedControlItem & { value: CinematicStyleSource })[];

/** Where a circle added on the image side starts: the middle of the picture. */
export const CINEMATIC_STYLE_NEW_POINT = { x: 0.5, y: 0.5 };

/** A color the picker opens on when adding to an empty list. */
export const CINEMATIC_STYLE_NEW_COLOR = "#808080";
