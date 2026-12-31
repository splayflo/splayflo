import { type MediaRef, toMediaRef } from "@splayflo/flow";

type PaletteInput =
  | { status: "waiting" }
  | { status: "multiple" }
  | { status: "image"; image: Extract<MediaRef, { kind: "image" }> };

/** A single image can arrive as a bare reference or as a one-item selection. */
export function readPaletteInput(payload: unknown): PaletteInput {
  if (Array.isArray(payload) && payload.length > 1) {
    return { status: "multiple" };
  }

  const media = toMediaRef(Array.isArray(payload) ? payload[0] : payload);
  return media?.kind === "image"
    ? { status: "image", image: media }
    : { status: "waiting" };
}
