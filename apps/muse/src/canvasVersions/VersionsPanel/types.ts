import type { VersionSide } from "@splayflo/sync";

/** One side of a version as the panel shows it: its row's label, its card count (null for histories alone) and its confirm's question. */
export type DescribedSide = {
  side: VersionSide;
  label: string;
  cards: number | null;
  question: string;
};

/** How a restore ended: restored (`historiesOnly` when no canvas row was), or refused with the words its toast shows. */
export type RestoreResult =
  | { kind: "restored"; historiesOnly: boolean }
  | { kind: "refused"; text: string };
