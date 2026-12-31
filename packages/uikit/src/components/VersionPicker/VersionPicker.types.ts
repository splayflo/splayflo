import type { ButtonSize } from "../Button";

/** Display strings for one generated version. Formatting happens in the app. */
export type VersionDetails = {
  model: string;
  /** Omitted when the model reference has no host. */
  host?: string;
  operation: string;
  endpoint?: string;
  /** The joined run settings; omitted when none were set. */
  settings?: string;
  started: string;
  took: string;
  mock: boolean;
};

export type Version = {
  /** Version identifier. May be non-contiguous if versions were deleted. */
  id: string | number;
  /**
   * What names the version on screen, in place of `id` when present. `id` keys
   * the row and is what `onChange` and `onDelete` receive; two versions may
   * share a `displayId`, never an `id`.
   */
  displayId?: string | number;
  /** ISO string or preformatted timestamp — displayed verbatim when no label. */
  timestamp: string;
  /** Optional relative-time display ("Yesterday", "2 days ago"). */
  label?: string;
  /** Optional badge ("Latest", "Original"). */
  tag?: string;
  /** When present, rows show the model and duration, and a details card opens. */
  details?: VersionDetails;
};

export type VersionPickerProps = {
  /** Ordered newest-first. */
  versions: Version[];
  /** Selected version id. */
  value: Version["id"];
  onChange: (id: Version["id"]) => void;
  /** Control density on the shared Button height scale. xs = 28px (default), sm = 32px. */
  size?: Extract<ButtonSize, "xs" | "sm">;
  /** Disables the trigger and both step buttons. */
  disabled?: boolean;
  /** When set, the popover offers deleting the selected version. */
  onDelete?: (id: Version["id"]) => void;
  /** Disables the delete row without disabling the picker. */
  deleteDisabled?: boolean;
  /** Why the row is disabled. Rendered under it, not as a tooltip. */
  deleteDisabledReason?: string;
  className?: string;
};
