import {
  auditLocalHistories,
  measureLocalMediaCleanup,
  requestPersistentStorage,
} from "@splayflo/flow";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { MuseApp, MuseRoot } from "@/components/MuseApp";
import { legacyStorage } from "@/flowStorage/legacyStorage";
import { museStorage } from "@/flowStorage/museStorage";
import type { MuseLaunchAttempt } from "@/offline/museLaunchAttempt";
import { startMuseOfflineReadiness } from "@/offline/museOfflineReadiness";
import { createMuseRouter } from "@/router/createMuseRouter";
import { museSession } from "@/session/museSession";

// Storage seam step 3: `await flowAuditHistories()` in the console lists the
// nodes whose stored history cannot be read, on the canvases this browser
// kept before sync (`legacyStorage`: the ones the first sign-in question
// moves; the account's histories are documents, which it does not read).
// Step 5: `await flowMeasureMediaCleanup()` times the local kind's media
// cleanup pass over that same data and says what it would change, writing
// nothing; Muse's own pass is the synced kind's now. Dev builds only.
if (import.meta.env.DEV) {
  Object.assign(window, {
    flowAuditHistories: () => auditLocalHistories(legacyStorage),
    flowMeasureMediaCleanup: () =>
      measureLocalMediaCleanup({
        localStorage: window.localStorage,
        now: () => Date.now(),
      }),
  });
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createMuseRouter>;
  }
}

export function mountMuse(attempt?: MuseLaunchAttempt): void {
  const rootElement = document.getElementById("root");
  if (!rootElement) {
    throw new Error("#root element not found in index.html");
  }
  const router = createMuseRouter({ storage: museStorage, launch: attempt });
  // biome-ignore lint/complexity/noVoid: one-shot persistent storage request
  void requestPersistentStorage();
  startMuseOfflineReadiness(museSession.adoptOfflineProofTransition);
  const root = createRoot(rootElement);
  attempt?.signal.addEventListener(
    "abort",
    () => {
      root.unmount();
      router.cancelMatches();
      router.history.destroy();
    },
    { once: true }
  );
  root.render(
    <StrictMode>
      <MuseRoot>
        <MuseApp launch={attempt} router={router} />
      </MuseRoot>
    </StrictMode>
  );
}
