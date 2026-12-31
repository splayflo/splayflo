import * as React from "react";
import { MEDIA_GC_DELAY_MS, MEDIA_UPLOAD_DELAY_MS } from "./constants";
import type { FlowStorage } from "./types";

const FlowStorageContext = React.createContext<FlowStorage | null>(null);

/**
 * Hands the app's one storage object to the editor and its nodes. Each app
 * mounts it once, in its root route, with the storage it put in the router
 * context, so loaders and components share one object.
 *
 * It also makes every pending save as soon as the page is hidden, and on
 * `pagehide` (D1): iPad Safari can discard a background tab without
 * `pagehide`, and a closed tab runs no timer. It starts the media cleanup
 * pass `MEDIA_GC_DELAY_MS` after it mounts; the pass decides whether it is
 * due (storage seam §7). It asks for an upload pass `MEDIA_UPLOAD_DELAY_MS`
 * after it mounts, and again, starting the retry doubling over, when the
 * browser comes back online (media store spec §5). On `online` and `offline`
 * it tells a storage that syncs (`storage.sync.connectivityChanged()`), which
 * cannot hear them itself: a wait for the server answers from the device's
 * copy at once when the browser goes offline (sync spec §8).
 */
export function FlowStorageProvider({
  storage,
  children,
}: {
  storage: FlowStorage;
  children: React.ReactNode;
}) {
  React.useEffect(() => {
    const saveNow = () => {
      // `idle` calls every registered flush before its first await, so the
      // saves are written before the browser can drop the page.
      storage.idle().catch((error: unknown) => {
        console.warn("flow: saving before the page was hidden failed", error);
      });
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        saveNow();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", saveNow);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", saveNow);
    };
  }, [storage]);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      storage.media.collectGarbage().catch((error: unknown) => {
        console.warn("flow: the media cleanup pass failed", error);
      });
    }, MEDIA_GC_DELAY_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [storage]);

  React.useEffect(() => {
    const send = (fresh: boolean) => {
      storage.media.sendQueued({ fresh }).catch((error: unknown) => {
        console.warn("flow: the media upload pass failed", error);
      });
    };
    const timer = setTimeout(() => send(false), MEDIA_UPLOAD_DELAY_MS);
    const onOnline = () => send(true);
    window.addEventListener("online", onOnline);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("online", onOnline);
    };
  }, [storage]);

  React.useEffect(() => {
    const onConnectivity = () => {
      storage.sync?.connectivityChanged();
    };
    window.addEventListener("online", onConnectivity);
    window.addEventListener("offline", onConnectivity);
    return () => {
      window.removeEventListener("online", onConnectivity);
      window.removeEventListener("offline", onConnectivity);
    };
  }, [storage]);

  return (
    <FlowStorageContext.Provider value={storage}>
      {children}
    </FlowStorageContext.Provider>
  );
}

export function useFlowStorage(): FlowStorage {
  const storage = React.useContext(FlowStorageContext);
  if (storage === null) {
    throw new Error("useFlowStorage must be used inside <FlowStorageProvider>");
  }
  return storage;
}
