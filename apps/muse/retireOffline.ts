import {
  MUSE_OFFLINE_PROTOCOL,
  retireOfflineAdmission,
} from "@/offline/createOfflineAdmission";
import {
  createMuseLaunchAttempt,
  MUSE_CANVAS_DEADLINE_MS,
  MUSE_STARTUP_DEADLINE_MS,
  museLaunchCanvasId,
} from "@/offline/museLaunchAttempt";
import { MUSE_SHELL_FAILURE } from "@/offline/museShellProtocol";
import {
  continueMuseCurrentLaunch,
  readMuseCurrentLaunch,
  readMuseUpdateTab,
  settleMuseCurrentLaunch,
} from "@/offline/museUpdateTab";

declare const __MUSE_RETIRED_APP_ENTRY__: string;

export async function launchRetiredMuse(
  commit: () => Promise<unknown>,
  launch: () => void,
  showRetry: (retry: () => Promise<unknown>) => void
): Promise<void> {
  try {
    await commit();
  } catch {
    showRetry(commit);
    return;
  }
  launch();
}

if (typeof __MUSE_RETIRED_APP_ENTRY__ !== "undefined") {
  await launchRetiredMuse(
    () => retireOfflineAdmission(indexedDB, MUSE_OFFLINE_PROTOCOL),
    () => {
      const selection = readMuseUpdateTab();
      if (selection) {
        continueMuseCurrentLaunch(selection);
      }
      const current = readMuseCurrentLaunch();
      const recover = () =>
        window.dispatchEvent(new CustomEvent(MUSE_SHELL_FAILURE));
      const startup = current
        ? createMuseLaunchAttempt({
            startupMs: MUSE_STARTUP_DEADLINE_MS,
            canvasMs: MUSE_CANVAS_DEADLINE_MS,
            onReady: () => settleMuseCurrentLaunch(current),
            recover,
          })
        : undefined;
      startup?.configure({
        historyMarker: current?.marker,
        canvasId: museLaunchCanvasId(window.location.pathname),
      });
      const path = __MUSE_RETIRED_APP_ENTRY__;
      import(/* @vite-ignore */ path)
        .then(async (entry: unknown) => {
          if (
            typeof entry !== "object" ||
            entry === null ||
            !("startMuse" in entry) ||
            typeof entry.startMuse !== "function"
          ) {
            throw new Error("Muse entry does not expose startup");
          }
          if (!startup?.attempt.signal.aborted) {
            await entry.startMuse(startup?.attempt);
          }
        })
        .catch(() => (startup ? startup.fail() : recover()));
    },
    (retry) =>
      window.dispatchEvent(
        new CustomEvent(MUSE_SHELL_FAILURE, { detail: retry })
      )
  );
}
