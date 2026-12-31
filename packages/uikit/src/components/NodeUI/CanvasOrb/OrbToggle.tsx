import { useId } from "react";
import { Switch } from "@/components/Switch";

/**
 * One on/off row. `OrbOption` covers the single-choice lists; a setting with
 * no second name to pick belongs in a switch instead, so it reads as a state
 * the user turns on rather than as a one-item list.
 *
 * The label carries `htmlFor`, so the whole row is the hit target — a 24px
 * switch alone is a poor one on a touch screen.
 */
export function OrbToggle({
  label,
  checked,
  onCheckedChange,
}: {
  label: string;
  checked: boolean;
  onCheckedChange: (next: boolean) => void;
}) {
  const id = useId();

  return (
    <label
      className="flex w-full items-center gap-[9px] rounded-[9px] px-[10px] pointer-coarse:py-3.5 py-[8px] font-semibold text-foreground text-xs hover:bg-overlay-hover"
      htmlFor={id}
    >
      {label}
      <Switch
        checked={checked}
        className="ml-auto"
        id={id}
        onCheckedChange={onCheckedChange}
        size="sm"
      />
    </label>
  );
}
