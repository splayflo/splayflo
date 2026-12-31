/** Who is signed in, and the way out, for the orb's account row. */
export type CanvasOrbAccount = {
  /** The signed-in person's email, shown on the row. */
  email: string;
  /** Optional status under the account row. */
  status?: string;
} & (
  | { onSignOut: () => void; signOutMessage?: never }
  | { onSignOut?: never; signOutMessage: string }
);

/** A row the app adds to the orb: a label and what selecting it does. */
export type CanvasOrbAction = {
  label: string;
  /** Called from the click itself, so it can still open a file picker. */
  onSelect: () => void;
};

export type CanvasOrbProps = {
  /** Restores focus after an action opens a dialog or panel. */
  triggerRef?: Ref<HTMLButtonElement>;
  socketZones?: { enabled: boolean; onChange: (enabled: boolean) => void };
  /** Opens the keyboard shortcut reference, the same one `⌘K` toggles. */
  onShowShortcuts: () => void;
  /** Reports when the settings menu opens and when it closes or unmounts. */
  onOpenChange?: (open: boolean) => void;
  /**
   * Omit the account row in System Settings when the application has no account.
   */
  account?: CanvasOrbAccount;
  /** App-specific destination under System Settings. */
  systemAction?: CanvasOrbAction;
  /**
   * Rows of the app's own, in an "Actions" section above Help. Left out or
   * empty, there is no section.
   */
  actions?: readonly CanvasOrbAction[];
};

import type { Ref } from "react";
