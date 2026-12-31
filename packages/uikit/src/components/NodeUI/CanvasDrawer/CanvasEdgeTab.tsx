import type { CanvasEdgeTabProps } from "./CanvasDrawer.types";

export function CanvasEdgeTab({ label, onClick }: CanvasEdgeTabProps) {
  return (
    <button
      className="absolute top-1/2 left-0 z-10 flex max-h-56 -translate-y-1/2 cursor-pointer select-none rounded-r-[9px] border border-[var(--chip-border)] border-l-0 bg-[var(--chip)] p-[16px_6px] text-muted-foreground text-section uppercase shadow-glass backdrop-blur-md transition-colors [writing-mode:vertical-rl] hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2"
      onClick={onClick}
      type="button"
    >
      {/* `truncate`, not `line-clamp-1`: WebKit lays a `-webkit-box` out
          horizontally under a vertical writing mode, so on iPad the tab
          turned sideways. */}
      <span className="truncate">{label}</span>
    </button>
  );
}
