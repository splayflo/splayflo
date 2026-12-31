import type * as React from "react";

/**
 * The canvas's status lines, stacked in one column at the top centre, under
 * the top chrome: the mock warning first, then whatever the canvas says
 * (read-only, reloading). An empty column takes no space.
 */
export function CanvasNotices({ children }: { children: React.ReactNode }) {
  return (
    <div className="absolute top-[52px] left-1/2 z-[11] flex w-max max-w-[calc(100%-2rem)] -translate-x-1/2 flex-col items-center gap-[6px] max-sm:top-16">
      {children}
    </div>
  );
}
