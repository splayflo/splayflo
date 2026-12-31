import { atom, type ReadableAtom } from "nanostores";
import {
  MUSE_SHELL_LAUNCH,
  MUSE_SHELL_LIVE_REVISION,
  MUSE_SHELL_STATUS,
  MUSE_WORKER_PATH,
  type MuseShellStatus,
  type MuseShellStatusRequest,
} from "./museShellProtocol";
import { requestMuseShellLaunch } from "./requestMuseShellLaunch";

const BUILD_ID = /^[a-f0-9]{64}$/;
const STATUS_DEADLINE_MS = 3000;
const UPDATE_CHECK_MS = 60_000;
const UPDATE_REQUEST_DEADLINE_MS = 10_000;

type WorkerPort = {
  scriptURL: string;
  state: ServiceWorkerState;
  addEventListener(
    type: "statechange",
    listener: () => void,
    options: AddEventListenerOptions
  ): void;
  postMessage(message: unknown, transfer: Transferable[]): void;
};

type RegistrationPort = {
  scope: string;
  active: WorkerPort | null;
  installing: WorkerPort | null;
  waiting: WorkerPort | null;
  update(): Promise<unknown>;
  addEventListener(
    type: "updatefound",
    listener: () => void,
    options: AddEventListenerOptions
  ): void;
};

type ServiceWorkerPort = {
  readonly controller: WorkerPort | null;
  register(
    url: string,
    options: RegistrationOptions
  ): Promise<RegistrationPort>;
  addEventListener(
    type: "controllerchange",
    listener: () => void,
    options: AddEventListenerOptions
  ): void;
};

type RegistrationOptionsForMuse = {
  production: boolean;
  secure: boolean;
  origin: string;
  apiBase: string;
  buildId: string | null;
  serviceWorker: ServiceWorkerPort | null;
};

export type MuseUpdateOffer = {
  readonly sourceBuildId: string;
  readonly targetBuildId: string;
  readonly liveRevision: number;
  readonly controller: WorkerPort;
  readonly candidate: WorkerPort;
};

export type RegisteredMuseWorker = {
  buildId: string;
  $status: ReadableAtom<MuseShellStatus | null>;
  $offer: ReadableAtom<MuseUpdateOffer | null>;
  checkForUpdate(): void;
  controls(offer: MuseUpdateOffer): boolean;
  isCurrentOffer(offer: MuseUpdateOffer): boolean;
  confirmOffer(offer: MuseUpdateOffer, signal: AbortSignal): Promise<boolean>;
  refresh(): Promise<MuseShellStatus | null>;
  isReady(): Promise<boolean>;
  dispose(): void;
};

function isSameOriginApi(apiBase: string, origin: string): boolean {
  try {
    const api = new URL(`${apiBase}/api/me`, origin);
    return api.origin === origin && !api.username && !api.password;
  } catch {
    return false;
  }
}

function decodeStatus(value: unknown): MuseShellStatus | null {
  if (
    typeof value !== "object" ||
    value === null ||
    !("buildId" in value && "complete" in value && "olderWindows" in value) ||
    !(typeof value.buildId === "string" || value.buildId === null) ||
    typeof value.complete !== "boolean" ||
    typeof value.olderWindows !== "boolean"
  ) {
    return null;
  }
  return {
    buildId: value.buildId,
    complete: value.complete,
    olderWindows: value.olderWindows,
    ...("liveRevision" in value && typeof value.liveRevision === "number"
      ? { liveRevision: value.liveRevision }
      : {}),
  };
}

function requestStatus(
  worker: WorkerPort,
  request: MuseShellStatusRequest,
  signal: AbortSignal
): Promise<MuseShellStatus | null> {
  if (signal.aborted) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    const abort = () => finish(null);
    const timer = setTimeout(abort, STATUS_DEADLINE_MS);
    function finish(value: MuseShellStatus | null): void {
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
      port1.close();
      resolve(value);
    }
    signal.addEventListener("abort", abort, { once: true });
    port1.onmessage = ({ data }: MessageEvent<unknown>) =>
      finish(decodeStatus(data));
    port1.onmessageerror = abort;
    try {
      worker.postMessage(request, [port2]);
    } catch {
      port2.close();
      abort();
    }
  });
}

export function registerMuseWorker({
  production,
  secure,
  origin,
  apiBase,
  buildId,
  serviceWorker,
}: RegistrationOptionsForMuse): RegisteredMuseWorker | null {
  if (
    !(
      production &&
      secure &&
      buildId &&
      BUILD_ID.test(buildId) &&
      serviceWorker
    ) ||
    typeof MessageChannel === "undefined" ||
    !isSameOriginApi(apiBase, origin)
  ) {
    return null;
  }

  const $status = atom<MuseShellStatus | null>(null);
  const $offer = atom<MuseUpdateOffer | null>(null);
  const lifetime = new AbortController();
  const { signal } = lifetime;
  const watched = new WeakSet<WorkerPort>();
  const pageBuild = buildId;
  const scope = new URL("/", origin).href;
  const script = new URL(MUSE_WORKER_PATH, origin).href;
  let registration: RegistrationPort | null = null;
  let observedActive: WorkerPort | null = null;
  let inFlight: {
    worker: WorkerPort;
    result: Promise<MuseShellStatus | null>;
  } | null = null;
  let checkingRegistration: {
    queued: boolean;
    timer: ReturnType<typeof setTimeout>;
  } | null = null;
  let updateTimer: ReturnType<typeof setTimeout> | undefined;
  let pageHidden = false;
  let checkingCandidate: {
    candidate: WorkerPort;
    controller: WorkerPort;
    check: AbortController;
  } | null = null;

  const install = serviceWorker
    .register(MUSE_WORKER_PATH, { scope: "/", updateViaCache: "none" })
    .then(
      (registered) => {
        if (!signal.aborted && registered.scope === scope) {
          registration = registered;
          registered.addEventListener("updatefound", watch, { signal });
          watch();
          wake();
        }
      },
      () => undefined
    );
  serviceWorker.addEventListener("controllerchange", watch, { signal });
  window.addEventListener("focus", wake, { signal });
  window.addEventListener("online", wake, { signal });
  window.addEventListener("pageshow", () => setPageHidden(false), { signal });
  window.addEventListener("pagehide", () => setPageHidden(true), { signal });
  document.addEventListener("visibilitychange", wake, { signal });

  function visible(): boolean {
    return !pageHidden && document.visibilityState !== "hidden";
  }

  function setPageHidden(hidden: boolean): void {
    pageHidden = hidden;
    wake();
  }

  function wake(): void {
    clearTimeout(updateTimer);
    if (!visible() || signal.aborted) {
      return;
    }
    checkForUpdate();
    updateTimer = setTimeout(wake, UPDATE_CHECK_MS);
  }

  function checkForUpdate(): void {
    const current = registration;
    if (!current || signal.aborted || !visible()) {
      return;
    }
    discover();
    if (checkingRegistration) {
      checkingRegistration.queued = true;
      return;
    }
    const check = {
      queued: false,
      timer: setTimeout(finish, UPDATE_REQUEST_DEADLINE_MS),
    };
    checkingRegistration = check;
    function finish(): void {
      if (checkingRegistration !== check) {
        return;
      }
      clearTimeout(check.timer);
      checkingRegistration = null;
      watch();
      if (check.queued) {
        checkForUpdate();
      }
    }
    Promise.resolve()
      .then(() => (signal.aborted ? undefined : current.update()))
      .then(finish, finish);
  }

  function controls({ controller }: MuseUpdateOffer): boolean {
    return (
      !signal.aborted &&
      serviceWorker?.controller === controller &&
      controller.state === "activated" &&
      controller.scriptURL === script
    );
  }

  function isCurrentOffer(offer: MuseUpdateOffer): boolean {
    return (
      $offer.get() === offer &&
      controls(offer) &&
      registration?.waiting === offer.candidate &&
      offer.candidate.state === "installed"
    );
  }

  function candidateStatus(candidate: WorkerPort, abort: AbortSignal) {
    return requestStatus(
      candidate,
      { type: MUSE_SHELL_STATUS, buildId: pageBuild, candidate: true },
      abort
    );
  }

  function isCompatible(
    status: MuseShellStatus | null
  ): status is MuseShellStatus & { buildId: string; liveRevision: number } {
    return (
      status?.complete === true &&
      typeof status.buildId === "string" &&
      BUILD_ID.test(status.buildId) &&
      status.buildId !== pageBuild &&
      status.liveRevision === MUSE_SHELL_LIVE_REVISION
    );
  }

  async function confirmOffer(offer: MuseUpdateOffer, abort: AbortSignal) {
    if (!isCurrentOffer(offer)) {
      return false;
    }
    const status = await candidateStatus(offer.candidate, abort);
    const confirmed =
      !abort.aborted &&
      isCurrentOffer(offer) &&
      isCompatible(status) &&
      status.buildId === offer.targetBuildId;
    if (status && !(confirmed || abort.aborted) && isCurrentOffer(offer)) {
      $offer.set(null);
    }
    return confirmed;
  }

  function discover(): void {
    const candidate = registration?.waiting;
    const controller = serviceWorker?.controller;
    const offer = $offer.get();
    if (offer && !isCurrentOffer(offer)) {
      $offer.set(null);
    }
    if (
      checkingCandidate !== null &&
      checkingCandidate.candidate === candidate &&
      checkingCandidate.controller === controller &&
      candidate.state === "installed" &&
      controller.state === "activated"
    ) {
      return;
    }
    checkingCandidate?.check.abort();
    checkingCandidate = null;
    if (
      !visible() ||
      candidate?.state !== "installed" ||
      candidate.scriptURL !== script ||
      controller?.state !== "activated" ||
      controller.scriptURL !== script ||
      candidate === controller
    ) {
      return;
    }
    const check = new AbortController();
    const flight = { candidate, controller, check };
    checkingCandidate = flight;
    const abort = AbortSignal.any([signal, check.signal]);
    const stillWaiting = () =>
      !abort.aborted &&
      registration?.waiting === candidate &&
      candidate.state === "installed" &&
      serviceWorker?.controller === controller &&
      controller.state === "activated";
    const proveOffer = async () => {
      const status = await candidateStatus(candidate, abort);
      if (!stillWaiting() || status === null) {
        return;
      }
      if (!isCompatible(status)) {
        $offer.set(null);
        return;
      }
      const pair = {
        sourceBuildId: pageBuild,
        targetBuildId: status.buildId,
        liveRevision: status.liveRevision,
      };
      const support = await requestMuseShellLaunch(
        controller,
        { type: MUSE_SHELL_LAUNCH, action: "supports", ...pair },
        abort
      );
      if (stillWaiting() && support !== null) {
        const previous = $offer.get();
        if (!support.ok || support.buildId !== undefined) {
          $offer.set(null);
        } else if (previous?.targetBuildId !== pair.targetBuildId) {
          $offer.set({ ...pair, controller, candidate });
        }
      }
    };
    proveOffer().finally(() => {
      if (checkingCandidate === flight) {
        checkingCandidate = null;
      }
    });
  }

  function publish(status: MuseShellStatus | null): void {
    const previous = $status.get();
    if (
      previous?.buildId !== status?.buildId ||
      previous?.complete !== status?.complete ||
      previous?.olderWindows !== status?.olderWindows
    ) {
      $status.set(status);
    }
  }

  function watch(): void {
    if (!registration || signal.aborted) {
      return;
    }
    const { active, installing, waiting } = registration;
    if (active !== observedActive) {
      observedActive = active;
      publish(null);
    }
    for (const worker of [
      active,
      installing,
      waiting,
      serviceWorker?.controller,
    ]) {
      if (worker && !watched.has(worker)) {
        watched.add(worker);
        worker.addEventListener("statechange", watch, { signal });
      }
    }
    refresh();
    discover();
  }

  async function refresh(): Promise<MuseShellStatus | null> {
    await install;
    const active = registration?.active;
    if (
      signal.aborted ||
      active?.state !== "activated" ||
      active.scriptURL !== script
    ) {
      publish(null);
      return null;
    }
    if (inFlight?.worker === active) {
      return inFlight.result;
    }
    const result = requestStatus(
      active,
      { type: MUSE_SHELL_STATUS, buildId: pageBuild },
      signal
    )
      .then((status) => {
        if (
          signal.aborted ||
          registration?.active !== active ||
          active.state !== "activated"
        ) {
          return null;
        }
        publish(status);
        return status;
      })
      .finally(() => {
        if (inFlight?.result === result) {
          inFlight = null;
        }
      });
    inFlight = { worker: active, result };
    return result;
  }

  return {
    buildId,
    $status,
    $offer,
    checkForUpdate,
    controls,
    isCurrentOffer,
    confirmOffer,
    refresh,
    async isReady() {
      const status = await refresh();
      return (
        status?.buildId === buildId && status.complete && !status.olderWindows
      );
    },
    dispose() {
      lifetime.abort();
      clearTimeout(updateTimer);
      clearTimeout(checkingRegistration?.timer);
      checkingRegistration = null;
      publish(null);
      $offer.set(null);
    },
  };
}
