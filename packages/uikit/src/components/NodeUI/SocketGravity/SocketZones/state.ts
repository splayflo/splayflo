import { atom, map } from "nanostores";
import type { ZoneGesture } from "./types";

/** Only the active editor writes these; no graph data or persistence. */
export const $socketZoneGesture = atom<ZoneGesture | null>(null);
export const $socketZoneActive = atom(false);
export const $socketZoneSettling = map<
  Record<string, { point: { x: number; y: number }; side: "source" | "target" }>
>({});
