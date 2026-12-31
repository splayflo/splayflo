import { atom } from "nanostores";

/**
 * The canvas id whose Versions panel is open, null when none (versions plan,
 * settlement 10): the note's "Versions" sets it and goes to that canvas, and
 * the canvas route opens the panel when its canvas id equals it.
 */
export const $versionsPanel = atom<string | null>(null);
