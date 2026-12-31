export type SelectionTone = "red" | "violet" | "pink" | "cyan" | "blue";

export const SELECTION_FILL_CLASS = {
  red: "bg-(--red-9)",
  violet: "bg-(--violet-9)",
  pink: "bg-(--pink-9)",
  cyan: "bg-(--cyan-9)",
  blue: "bg-(--blue-9)",
} satisfies Record<SelectionTone, string>;

export const SELECTION_BORDER_CLASS = {
  red: "border-(--red-9)",
  violet: "border-(--violet-9)",
  pink: "border-(--pink-9)",
  cyan: "border-(--cyan-9)",
  blue: "border-(--blue-9)",
} satisfies Record<SelectionTone, string>;

export const SELECTION_COLORS = [
  { tone: "red", label: "Red", token: "--red-9" },
  { tone: "violet", label: "Violet", token: "--violet-9" },
  { tone: "pink", label: "Magenta", token: "--pink-9" },
  { tone: "cyan", label: "Cyan", token: "--cyan-9" },
  { tone: "blue", label: "Blue", token: "--blue-9" },
] satisfies readonly { tone: SelectionTone; label: string; token: string }[];
