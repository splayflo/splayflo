import { TOOL_KEYS } from "@/components/Compositor/constants";
import type { CompositorTool } from "@/components/Compositor/types";

export type KeyCommand =
  | { type: "escape" }
  | { type: "undo" }
  | { type: "redo" }
  | { type: "delete" }
  | { type: "pan-hold" }
  | { type: "tool"; tool: CompositorTool }
  | { type: "apply-crop" }
  | { type: "none" };

export type KeyInput = {
  key: string;
  shiftKey: boolean;
  mod: boolean;
  altKey: boolean;
  inText: boolean;
};

export function compositorKeyCommand({
  key,
  shiftKey,
  mod,
  altKey,
  inText,
}: KeyInput): KeyCommand {
  if (key === "Escape") {
    return { type: "escape" };
  }
  if (mod && key.toLowerCase() === "z") {
    return shiftKey ? { type: "redo" } : { type: "undo" };
  }
  if (inText) {
    return { type: "none" };
  }
  if (key === "Delete" || key === "Backspace") {
    return { type: "delete" };
  }
  if (key === " ") {
    return { type: "pan-hold" };
  }
  if (key === "Enter") {
    return { type: "apply-crop" };
  }
  if (!(mod || altKey)) {
    const entry = Object.entries(TOOL_KEYS).find(
      ([letter]) => letter === key.toLowerCase()
    );
    if (entry) {
      return { type: "tool", tool: entry[1] };
    }
  }
  return { type: "none" };
}
