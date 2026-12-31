import type { CanvasHelpSection } from "@splayflo/uikit";
import {
  KEYBOARD_ENTRIES,
  KEYBOARD_TITLE,
  MOCK_ENTRY,
  TOUCH_ENTRIES,
  TOUCH_KEYBOARD_SECTION_TITLE,
  TOUCH_TITLE,
} from "./constants";
import type { HelpDevice } from "./types";

/**
 * What the help panel lists for a device: on a keyboard device its
 * shortcuts, with the key names its keyboard has; on a touch device the
 * gestures first, then the shortcuts for a keyboard attached to it.
 */
export function helpContent(device: HelpDevice): {
  title: string;
  sections: CanvasHelpSection[];
} {
  const keyboard = KEYBOARD_ENTRIES[device.keys];
  if (!device.touch) {
    return {
      title: KEYBOARD_TITLE,
      sections: [{ entries: [...keyboard, MOCK_ENTRY] }],
    };
  }
  return {
    title: TOUCH_TITLE,
    sections: [
      { entries: [...TOUCH_ENTRIES, MOCK_ENTRY] },
      { title: TOUCH_KEYBOARD_SECTION_TITLE, entries: keyboard },
    ],
  };
}
