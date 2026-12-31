/**
 * One row that does something rather than setting something: no tick, since
 * there is no state to show. A trailing key names the shortcut that does the
 * same thing, so the row also teaches it; a row with no shortcut has none.
 */
export function OrbAction({
  label,
  keys,
  onSelect,
}: {
  label: string;
  keys?: string;
  onSelect: () => void;
}) {
  return (
    <button
      className="flex w-full items-center gap-[9px] rounded-[9px] px-[10px] pointer-coarse:py-3.5 py-[8px] text-left font-semibold text-foreground text-xs hover:bg-overlay-hover"
      onClick={onSelect}
      type="button"
    >
      {label}
      {keys === undefined ? null : (
        <kbd className="ml-auto rounded-[5px] border border-[var(--chip-border)] bg-glass-inset-bg px-[7px] py-[2px] font-mono font-normal text-[0.625rem] text-muted-foreground">
          {keys}
        </kbd>
      )}
    </button>
  );
}
