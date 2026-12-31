import type { ReactNode } from "react";
import { cn } from "@/utils/cn";

/**
 * One selectable row. Every setting in this menu is a single-choice list, so
 * they all share this shape: optional leading swatch, label, tick when active.
 */
export function OrbOption({
  label,
  active,
  onSelect,
  swatch,
}: {
  label: string;
  active: boolean;
  onSelect: () => void;
  swatch?: ReactNode;
}) {
  return (
    <button
      className="flex w-full items-center gap-[9px] rounded-[9px] px-[10px] pointer-coarse:py-3.5 py-[8px] text-left font-semibold text-foreground text-xs hover:bg-overlay-hover"
      onClick={onSelect}
      type="button"
    >
      {swatch}
      {label}
      <span
        className={cn(
          "ml-auto text-[var(--accent)] text-meta",
          !active && "opacity-0"
        )}
      >
        ✓
      </span>
    </button>
  );
}
