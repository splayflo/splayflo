import type { XYPosition } from "@xyflow/react";
import type { ReactNode } from "react";

/**
 * Config for a sync picker node: single value, single output handle, no
 * fetch. The factory owns the node shell; the domain owns the picker control.
 */
export type PickerNodeConfig<TValue> = {
  kind: string;
  title: string;
  defaultPosition?: XYPosition;
  outHandle: string;
  outRowLabel: string;
  outRowTypeHint?: string;
  /** Read the picker value out of node data (guard + narrow here). */
  getValue: (data: Record<string, unknown>) => TValue | null;
  /** Build the data patch for a newly picked value. */
  buildPatch: (value: TValue | null) => Record<string, unknown>;
  /** Domain picker control (autocomplete, select, model selector…). */
  renderPicker: (props: {
    value: TValue | null;
    onChange: (value: TValue | null) => void;
  }) => ReactNode;
};
