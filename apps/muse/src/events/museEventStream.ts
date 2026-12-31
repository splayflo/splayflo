import { API_BASE } from "@/components/Flow/apiBase";
import { museSession } from "@/session/museSession";
import { EVENTS_PATH } from "./constants";
import { createMuseEventStream } from "./createMuseEventStream";

/**
 * This tab's one event stream (sync spec §12), shared by the generative
 * adapter (job rings) and the sync remote (sync events). It is built while
 * this module loads, inside the import cycle museStorage → sync remote →
 * stream → session → museStorage, so it reads the session only inside its
 * functions, never `museSession` itself while loading; building it opens
 * nothing, and its first use starts it.
 */
export const museEventStream = createMuseEventStream({
  // Looked up per call, so a test's spy on the global fetch is seen.
  fetchFn: (url, init) => fetch(url, init),
  url: `${API_BASE}${EVENTS_PATH}`,
  session: {
    tabPersonId: () => museSession.tabPersonId(),
    captureAuthAttempt: () => museSession.captureAuthAttempt(),
    reportAuthLoss: (attempt) => museSession.reportAuthLoss(attempt),
    waitForSignIn: (signal, attempt) =>
      museSession.waitForSignIn(signal, attempt),
    whenSignedIn: () => museSession.whenSignedIn(),
  },
});
