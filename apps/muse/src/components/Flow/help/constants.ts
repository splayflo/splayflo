import type { CanvasHelpEntry } from "@splayflo/uikit";

export const KEYBOARD_TITLE = "Keyboard Shortcuts";
export const TOUCH_TITLE = "Gestures";
export const TOUCH_KEYBOARD_SECTION_TITLE = "With a keyboard";

/** The same actions in the same order on both keyboards; only the key names
    differ. A Mac shows its symbols, a PC its key names. */
export const KEYBOARD_ENTRIES = {
  mac: [
    { keys: "⌘ K", description: "Show this list" },
    { keys: "double-click", description: "Add a node" },
    { keys: "⌥ drag", description: "Cut wires" },
    {
      keys: "B, then drag",
      description: "Band wires · drag a band to move it",
    },
    { keys: "double-click a band", description: "Release its wires" },
    { keys: "⇧ drag", description: "Select an area" },
    { keys: "⌘ G", description: "Group the selection" },
    { keys: "⌘ Z", description: "Undo the last canvas edit" },
    { keys: "⇧ ⌘ Z", description: "Redo" },
    { keys: "⌘ C", description: "Copy selected nodes" },
    { keys: "⌘ V", description: "Paste nodes" },
    { keys: "⌫", description: "Delete selection · ungroup a selected group" },
    { keys: "⇧ ⌫", description: "Delete a group and its nodes" },
    { keys: "Esc", description: "Close / abort" },
  ],
  pc: [
    { keys: "Ctrl K", description: "Show this list" },
    { keys: "double-click", description: "Add a node" },
    { keys: "Alt drag", description: "Cut wires" },
    {
      keys: "B, then drag",
      description: "Band wires · drag a band to move it",
    },
    { keys: "double-click a band", description: "Release its wires" },
    { keys: "Shift drag", description: "Select an area" },
    { keys: "Ctrl G", description: "Group the selection" },
    { keys: "Ctrl Z", description: "Undo the last canvas edit" },
    { keys: "Ctrl Y", description: "Redo" },
    { keys: "Ctrl C", description: "Copy selected nodes" },
    { keys: "Ctrl V", description: "Paste nodes" },
    {
      keys: "Delete",
      description: "Delete selection · ungroup a selected group",
    },
    { keys: "Shift Delete", description: "Delete a group and its nodes" },
    { keys: "Esc", description: "Close / abort" },
  ],
} satisfies Record<"mac" | "pc", CanvasHelpEntry[]>;

/** What a finger and a pen do on the canvas. */
export const TOUCH_ENTRIES = [
  { keys: "drag", description: "Move around the canvas" },
  { keys: "pinch", description: "Zoom" },
  { keys: "double-tap", description: "Add a node" },
  { keys: "hold, then drag", description: "Select an area" },
  { keys: "scissors + drag", description: "Cut wires" },
  {
    keys: "Band wires + drag",
    description: "Gather wires · drag a band to move it",
  },
  { keys: "Pencil", description: "Cut wires: draw across them" },
  { keys: "tap a wire", description: "Show its delete button" },
] satisfies CanvasHelpEntry[];

export const MOCK_ENTRY = {
  keys: "Mock LLM",
  description:
    "Fake text, images, and video from the server. Nothing is billed.",
} satisfies CanvasHelpEntry;
