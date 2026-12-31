import { useStore } from "@nanostores/react";
import { Toaster } from "@splayflo/uikit";
import { type AnyRouter, RouterProvider } from "@tanstack/react-router";
import { useLayoutEffect } from "react";
import { OpeningCanvasesScreen } from "@/components/CanvasArrival";
import { GenerationAttention } from "@/components/GenerationAttention/GenerationAttention";
import { SessionGate } from "@/components/Session";
import type { MuseLaunchAttempt } from "@/offline/museLaunchAttempt";
import { museSession } from "@/session/museSession";
import type { MuseSession } from "@/session/types";
import { museSignOut } from "@/signOut/museSignOut";
import type { MuseSignOut } from "@/signOut/types";
import { MuseOfflineReader } from "./MuseOfflineReader";

type MuseAppProps = {
  router: AnyRouter;
  launch?: MuseLaunchAttempt;
  /** The tab's session; tests pass their own. */
  session?: MuseSession;
  /** The page's sign-outs, for the gate's "Signing out…"; tests pass their own. */
  signOut?: MuseSignOut;
};

function SessionRouter({
  router,
  session,
  launch,
}: {
  router: AnyRouter;
  session: MuseSession;
  launch?: MuseLaunchAttempt;
}) {
  const account = useStore(session.$localAccount);
  const reader = useStore(session.$localReader);
  const masked = useStore(session.$privateMasked);
  useLayoutEffect(() => {
    if (
      !masked &&
      account !== null &&
      (account.kind !== "local-only" || reader !== null)
    ) {
      launch?.canvasAdmitted();
    }
  }, [account, launch, masked, reader]);
  if (account?.kind === "local-only") {
    return reader === null ? null : (
      <MuseOfflineReader
        history={router.history}
        launch={launch}
        reader={reader}
        session={session}
      />
    );
  }
  return (
    <GenerationAttention>
      <RouterProvider router={router} />
      <OpeningCanvasesScreen router={router} />
    </GenerationAttention>
  );
}

function LaunchSessionStatus({
  launch,
  session,
  signOut,
}: {
  launch: MuseLaunchAttempt;
  session: MuseSession;
  signOut: MuseSignOut;
}) {
  const state = useStore(session.$state);
  const account = useStore(session.$localAccount);
  const ownSignOut = useStore(signOut.$state);
  const parked = useStore(signOut.$signingOut);
  useLayoutEffect(() => {
    launch.shellReady();
    if (
      (account === null || (ownSignOut.kind === "idle" && !parked)) &&
      (state.kind === "signed-out" ||
        state.kind === "person-changed" ||
        state.kind === "access-denied")
    ) {
      launch.terminalReady();
    }
  }, [account, launch, ownSignOut.kind, parked, state.kind]);
  return null;
}

/**
 * The page: the session gate first, and the router only once the gate has
 * named this tab's person. `RouterProvider` starts the router's first load
 * when it mounts, so no loader runs, and the storage is asked nothing,
 * before then: the synced storage's loaders wait on that person (sync spec
 * §12), and the gate's own screens (signed out, "This browser was last used
 * by …", "Can't reach the server") must show without them, and so must
 * "Signing out…" on a page whose loaders wait behind another tab's sign-out
 * (sync spec §12). Until the router's first load settles, "Opening your
 * canvases…" stands in for the page it has not rendered yet. The toasts sit
 * outside the router because those screens raise "Leave anyway".
 */
export function MuseApp({
  router,
  launch,
  session = museSession,
  signOut = museSignOut,
}: MuseAppProps) {
  return (
    <>
      <main data-layout="full-bleed" id="main-content">
        <div data-layout="full-bleed" id="page-root">
          <SessionGate session={session} signOut={signOut}>
            <SessionRouter launch={launch} router={router} session={session} />
          </SessionGate>
          {launch ? (
            <LaunchSessionStatus
              launch={launch}
              session={session}
              signOut={signOut}
            />
          ) : null}
        </div>
      </main>
      <Toaster />
    </>
  );
}
