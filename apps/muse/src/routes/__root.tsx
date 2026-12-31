import { FlowStorageProvider } from "@splayflo/flow";
import { createRootRouteWithContext, Outlet } from "@tanstack/react-router";
import type { MuseCanvasRouteContext } from "@/canvasRoutes/types";
import "@/styles/global.css";

/**
 * The page's layout, the session gate and the toasts are outside the router
 * (`MuseApp`): the router mounts only once the gate has named this tab's
 * person.
 */
function RootComponent() {
  // The storage the loaders get from the router context, handed to the editor
  // too, so both use one object: Muse's synced kind (sync spec §12).
  const { storage } = Route.useRouteContext();

  return (
    <FlowStorageProvider storage={storage}>
      <Outlet />
    </FlowStorageProvider>
  );
}

export const Route = createRootRouteWithContext<MuseCanvasRouteContext>()({
  component: RootComponent,
});
