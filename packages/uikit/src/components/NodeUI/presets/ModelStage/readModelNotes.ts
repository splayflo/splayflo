import { MODEL_NOTE_TEXT } from "./constants";
import type { ModelNote } from "./types";

const isModelNote = (value: unknown): value is ModelNote =>
  typeof value === "string" && Object.hasOwn(MODEL_NOTE_TEXT, value);

/**
 * Reads a View's notes out of anything: each known note once, in the order
 * stored; anything else (another build's note, a value of the wrong type)
 * is left out.
 */
export function readModelNotes(value: unknown): ModelNote[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return [...new Set(value.filter(isModelNote))];
}
