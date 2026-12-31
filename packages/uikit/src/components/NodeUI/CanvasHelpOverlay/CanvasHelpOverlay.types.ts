export type CanvasHelpEntry = {
  keys: string;
  description: string;
};

/** A run of entries, under a heading when `title` is given. */
export type CanvasHelpSection = {
  title?: string;
  entries: CanvasHelpEntry[];
};

export type CanvasHelpOverlayProps = {
  open: boolean;
  /** The panel's heading and accessible name ("Keyboard Shortcuts",
      "Gestures"): what the device in hand works with. */
  title: string;
  sections: CanvasHelpSection[];
  onClose: () => void;
};
