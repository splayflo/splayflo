import { type AnyRouter, useRouterState } from "@tanstack/react-router";
import { SessionCard } from "@/components/Session/SessionCard";
import { OPENING_CANVASES_TEXT } from "./constants";

/**
 * "Opening your canvases…" in place of the page until the router's first
 * load has settled (final review, I1): the router renders nothing until its
 * loaders answer, and they wait for the canvases (up to `SYNC_OPEN_WAIT_MS`
 * while the event stream does not open). It shows while the router holds no
 * matches: TanStack commits a load's matches only once its loaders (and the
 * load a redirect starts) have answered, and from then on it always holds
 * some, so a later switch between canvases never shows it. The router's
 * matches and this screen change in one render, so the two never show
 * together. It sits beside `RouterProvider`, since the router mounts no
 * route before that first commit.
 */
export function OpeningCanvasesScreen({ router }: { router: AnyRouter }) {
  const opening = useRouterState({
    router,
    select: (state) => state.matches.length === 0,
  });
  if (!opening) {
    return null;
  }
  return <OpeningCanvasesStatus />;
}

export function OpeningCanvasesStatus() {
  return (
    <div className="grid h-full w-full place-items-center p-4">
      <SessionCard>
        <output className="text-foreground text-sm">
          {OPENING_CANVASES_TEXT}
        </output>
      </SessionCard>
    </div>
  );
}
