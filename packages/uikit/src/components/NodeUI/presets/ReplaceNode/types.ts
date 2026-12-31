import type { SelectionTone } from "@/components/NodeUI/presets/ReplaceNode/polygon/selectionColors";

export type Point = { x: number; y: number };
export type Region = {
  /** Vertices relative to these bounds. Older and detected regions are rectangles. */
  points?: readonly Point[];
  tone?: SelectionTone;
  id: string;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

export type Replacement = {
  id: string;
  referenceId: string | null;
  /** Explicitly chosen text-only edit; an unassigned image reference stays distinct. */
  textOnly?: boolean;
  targetIds: string[];
  note: string;
  enabled: boolean;
};

export type ReferenceImage = { id: string; name: string; src: string };

export type ReplaceSourceImage = { src: string; width: number; height: number };

export type ReplaceEditorValue = { pairs: Replacement[]; regions: Region[] };
