import { atom, type ReadableAtom } from "nanostores";
import { API_BASE } from "@/components/Flow/apiBase";
import { museStorage } from "@/flowStorage/museStorage";
import { PERSON_STORAGE_KEY } from "@/session/constants";
import { fetchMe } from "@/session/fetchMe";
import { museOfflineAdmission, museSession } from "@/session/museSession";
import { readStoredPerson } from "@/session/readStoredPerson";
import { OFFLINE_ADMISSION_KEY } from "./createOfflineAdmission";
import { createOfflineCopyScope } from "./createOfflineCopyScope";
import { MUSE_SHELL_BUILD_META } from "./museShellProtocol";
import {
  type OfflinePreparationDeps,
  prepareOfflineAdmission,
  readPreparedOfflineAdmission,
} from "./prepareOfflineAdmission";
import {
  type RegisteredMuseWorker,
  registerMuseWorker,
} from "./registerMuseWorker";

const STATUS_REFRESH_MS = 5000;
const $ready = atom(false);
export const $museOfflineReady: ReadableAtom<boolean> = $ready;
const $worker = atom<RegisteredMuseWorker | null>(null);
export const $museReleaseWorker: ReadableAtom<RegisteredMuseWorker | null> =
  $worker;

let changeSettingsVisibility: ((open: boolean) => void) | null = null;

export function setMuseOfflineSettingsOpen(open: boolean): void {
  changeSettingsVisibility?.(open);
}

/** Starts at the production entry point, independently of router and account startup. */
export function startMuseOfflineReadiness(
  onProofTransition?: OfflinePreparationDeps["onProofTransition"]
): void {
  if (
    changeSettingsVisibility ||
    !import.meta.env.PROD ||
    !window.isSecureContext
  ) {
    return;
  }
  const worker = registerMuseWorker({
    production: true,
    secure: true,
    origin: window.location.origin,
    apiBase: API_BASE,
    buildId:
      document
        .querySelector(`meta[name="${MUSE_SHELL_BUILD_META}"]`)
        ?.getAttribute("content") ?? null,
    serviceWorker: navigator.serviceWorker ?? null,
  });
  if (!worker) {
    return;
  }
  $worker.set(worker);

  const copyScope = createOfflineCopyScope(
    museStorage.sync.$status,
    museStorage.readLocalCopyScope
  );
  const preparation: OfflinePreparationDeps = {
    admission: museOfflineAdmission,
    captureAuthAttempt: museSession.captureAuthAttempt,
    storedPersonId: () => readStoredPerson()?.id ?? null,
    checkShell: worker.isReady,
    checkIdentity: (signal) => fetchMe({ fetchFn: fetch, signal }),
    readLocalCopyScope: copyScope.read,
    reportAuthLoss: museSession.reportAuthLoss,
    onProofTransition,
  };

  let settingsOpen = false;
  let pageHidden = false;
  let current: AbortController | null = null;
  let pending = false;
  let prepareNext = false;
  let poll: ReturnType<typeof setTimeout> | undefined;

  function canCheck(): boolean {
    return (
      !pageHidden &&
      document.visibilityState !== "hidden" &&
      !museSession.$privateMasked.get() &&
      museSession.captureAuthAttempt() !== null &&
      copyScope.canCheck()
    );
  }

  function clear(): void {
    $ready.set(false);
    current?.abort();
  }

  async function check(
    signal: AbortSignal,
    mayPrepare: boolean
  ): Promise<void> {
    const saved = await readPreparedOfflineAdmission(preparation, signal);
    if (signal.aborted) {
      return;
    }
    if (saved) {
      $ready.set(canCheck());
      return;
    }
    $ready.set(false);
    if (mayPrepare && navigator.onLine && canCheck()) {
      const prepared = await prepareOfflineAdmission(preparation, signal);
      if (!signal.aborted && prepared) {
        $ready.set(canCheck());
      }
    }
  }

  function refresh(mayPrepare = false): void {
    if (!canCheck()) {
      clear();
      return;
    }
    prepareNext ||= mayPrepare;
    if (current) {
      pending = true;
      return;
    }
    const attempt = new AbortController();
    current = attempt;
    const prepare = prepareNext;
    prepareNext = false;
    check(attempt.signal, prepare).finally(() => {
      current = null;
      if (pending) {
        pending = false;
        refresh();
      }
    });
  }

  function schedulePoll(): void {
    clearTimeout(poll);
    if (canCheck() && (settingsOpen || worker?.$status.get()?.olderWindows)) {
      poll = setTimeout(() => {
        // Older uncontrolled windows can close without any worker lifecycle event.
        refresh(worker?.$status.get()?.olderWindows === true);
        schedulePoll();
      }, STATUS_REFRESH_MS);
    }
  }

  function wake(): void {
    refresh(true);
    schedulePoll();
  }

  changeSettingsVisibility = (open) => {
    settingsOpen = open;
    if (open) {
      refresh(true);
    }
    schedulePoll();
  };
  worker.$status.listen((status) => {
    if (
      status?.buildId === worker.buildId &&
      status.complete &&
      !status.olderWindows
    ) {
      wake();
    } else {
      clear();
      schedulePoll();
    }
  });
  museSession.$state.listen(wake);
  museSession.$privateMasked.listen(wake);
  copyScope.watch(clear, wake);
  window.addEventListener("online", wake);
  window.addEventListener("focus", wake);
  window.addEventListener("pagehide", () => {
    pageHidden = true;
    wake();
  });
  window.addEventListener("pageshow", () => {
    pageHidden = false;
    wake();
  });
  window.addEventListener("storage", (event) => {
    if (
      event.key === null ||
      event.key === OFFLINE_ADMISSION_KEY ||
      event.key === PERSON_STORAGE_KEY
    ) {
      clear();
      wake();
    }
  });
  document.addEventListener("visibilitychange", wake);
  wake();
}
