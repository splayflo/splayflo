import { createRouter, type RouterHistory } from "@tanstack/react-router";
import type { MuseCanvasRouteContext } from "@/canvasRoutes/types";
import { routeTree } from "@/routeTree.gen";
import { createMuseBrowserHistory } from "./museBrowserHistory";

/**
 * Muse's router over `storage`; tests pass their own history. Its loads are
 * view transitions once the first has committed. The first is not: the
 * router commits a load inside the transition's update, which the browser
 * runs only after a rendered frame, so on a page that renders none (a hidden
 * window that still reports itself visible) the first load never committed
 * and the page stayed on "Opening your canvases…". It has nothing of the
 * router's to cross-fade from anyway: that screen is outside the router.
 */
export function createMuseRouter({
  history,
  ...context
}: MuseCanvasRouteContext & {
  history?: RouterHistory;
}) {
  const router = createRouter({
    routeTree,
    defaultViewTransition: false,
    context,
    history:
      history ??
      (context.launch?.historyMarker
        ? createMuseBrowserHistory(context.launch.historyMarker)
        : undefined),
  });
  if (!history && context.launch?.canvasId) {
    const native = router.history.location;
    // RouterProvider canonicalizes the initial URL in place. A handoff
    // preserves the native entry's exact query and fragment, including
    // encodings that the router's parse/stringify round trip normalizes.
    const canonical = router.buildLocation({
      to: router.latestLocation.pathname,
      search: true,
      params: true,
      hash: true,
      state: true,
      _includeValidateSearch: true,
    });
    const replace = router.history.replace;
    router.history.replace = (path, state: unknown, options) => {
      const sameInitialEntry = router.history.location.state === native.state;
      replace(
        sameInitialEntry && path === canonical.publicHref ? native.href : path,
        state,
        options
      );
    };
  }
  // `onLoad` fires once a load's matches are committed; a redirect commits
  // only the load it starts.
  const stopListening = router.subscribe("onLoad", () => {
    stopListening();
    router.update({ ...router.options, defaultViewTransition: true });
  });
  return router;
}
