import {
  MUSE_SHELL_ENTRY_ATTRIBUTE,
  MUSE_SHELL_FAILURE,
  MUSE_SHELL_REPAIR,
} from "@/offline/museShellProtocol";

const RETRY_DEADLINE_MS = 20_000;
const UNAVAILABLE = "Connect to the internet and try again.";
const WAITING =
  "Close all windows and tabs on this Muse site, including this page and any published pages, then reopen Muse.";
const REJECTED_RETIREMENT =
  "Muse could not finish updating offline access on this device. Try again.";
const CHUNK_LOAD_FAILURE =
  /^(failed to (fetch dynamically imported module|load module script)|importing a module script failed|error loading dynamically imported module)/i;
const RECOVERY_STYLE = `
  dialog[data-muse-recovery] { position: fixed; inset: 0; margin: 0; width: 100%; max-width: none;
    height: 100%; max-height: none; box-sizing: border-box; border: 0; padding: 1.5rem;
    background: #fbfaf8; color: #252527; font: 1rem/1.5 system-ui, sans-serif; color-scheme: light dark; }
  dialog[data-muse-recovery][open] { display: grid; place-items: center; }
  dialog[data-muse-recovery] section { width: min(100%, 25rem); }
  dialog[data-muse-recovery] h1 { margin: 0; font-size: 1.5rem; }
  dialog[data-muse-recovery] p { margin: 0.75rem 0 1.25rem; }
  dialog[data-muse-recovery] button { font: inherit; padding: 0.35rem 0.9rem; }
  @media (prefers-color-scheme: dark) {
    dialog[data-muse-recovery] { background: #101113; color: #f5f4f2; }
  }
`;

declare const __MUSE_INLINE_SHELL_RECOVERY__: "app" | "retry-page";

type RetryResult = "repaired" | "waiting" | "unavailable";
type RetryGate = () => Promise<unknown>;

export type MuseLaunchRecoveryActions = {
  retry: () => Promise<boolean>;
  previous?: () => Promise<boolean>;
  current: () => Promise<boolean>;
};

export function showMuseLaunchRecovery(
  actions: MuseLaunchRecoveryActions
): void {
  if (document.querySelector("dialog[data-muse-recovery]")) {
    return;
  }
  if (!document.body) {
    document.addEventListener(
      "DOMContentLoaded",
      () => showMuseLaunchRecovery(actions),
      { once: true }
    );
    return;
  }
  const style = document.createElement("style");
  style.textContent = RECOVERY_STYLE;
  document.head.append(style);
  const dialog = document.createElement("dialog");
  dialog.setAttribute("data-muse-recovery", "");
  dialog.setAttribute("aria-labelledby", "muse-recovery-title");
  const section = document.createElement("section");
  const title = document.createElement("h1");
  title.id = "muse-recovery-title";
  title.textContent = "Muse could not start this version";
  const status = document.createElement("p");
  status.setAttribute("role", "status");
  status.textContent = "Choose a version to reopen this canvas.";
  section.append(title, status);
  const buttons = document.createElement("div");
  const choices = [
    { label: "Retry update", action: actions.retry },
    { label: "Open previous version", action: actions.previous },
    { label: "Open current version", action: actions.current },
  ];
  for (const { label, action } of choices) {
    if (!action) {
      continue;
    }
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.autofocus = action === actions.retry;
    button.addEventListener("click", async () => {
      if (button.disabled) {
        return;
      }
      for (const choice of buttons.querySelectorAll("button")) {
        choice.disabled = true;
      }
      status.textContent = "Checking version…";
      if (await action().catch(() => false)) {
        return;
      }
      status.textContent =
        "This version could not be reopened. Try again or choose another version.";
      for (const choice of buttons.querySelectorAll("button")) {
        choice.disabled = false;
      }
      button.focus();
    });
    buttons.append(button);
  }
  section.append(buttons);
  dialog.append(section);
  dialog.addEventListener("cancel", (event) => event.preventDefault());
  document.body.append(dialog);
  dialog.showModal();
}

function withinRetryDeadline<T>(work: Promise<T>, fallback: T): Promise<T> {
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => resolve(fallback), RETRY_DEADLINE_MS);
    work
      .then(resolve, () => resolve(fallback))
      .finally(() => window.clearTimeout(timer));
  });
}

async function askWorkerToRepair(
  worker: ServiceWorker | null
): Promise<boolean> {
  if (!worker) {
    return false;
  }
  const channel = new MessageChannel();
  try {
    return await withinRetryDeadline(
      new Promise<boolean>((resolve) => {
        channel.port1.onmessage = ({ data }: MessageEvent<unknown>) => {
          resolve(
            typeof data === "object" &&
              data !== null &&
              "repaired" in data &&
              data.repaired === true
          );
        };
        worker.postMessage({ type: MUSE_SHELL_REPAIR }, [channel.port2]);
      }),
      false
    );
  } finally {
    channel.port1.close();
  }
}

async function checkForUpdate(
  registration: ServiceWorkerRegistration,
  signal: AbortSignal
): Promise<void> {
  await registration.update().catch(() => undefined);
  const installing = registration.installing;
  if (!installing || signal.aborted) {
    return;
  }
  await new Promise<void>((resolve) => {
    const check = () => {
      if (installing.state !== "installing" && installing.state !== "parsed") {
        installing.removeEventListener("statechange", check);
        resolve();
      }
    };
    installing.addEventListener("statechange", check, { signal });
    signal.addEventListener("abort", () => resolve(), { once: true });
    check();
  });
}

async function repairAndUpdate(): Promise<RetryResult> {
  // On a first online load, there may be no registration to recover yet.
  if (!("serviceWorker" in navigator)) {
    return "repaired";
  }
  const registration = await withinRetryDeadline(
    navigator.serviceWorker.getRegistration("/"),
    undefined
  );
  if (!registration) {
    return "repaired";
  }
  const active = registration.active;
  const observing = new AbortController();
  const update = withinRetryDeadline(
    checkForUpdate(registration, observing.signal),
    undefined
  );
  try {
    const repaired = await askWorkerToRepair(active);
    if (repaired) {
      return "repaired";
    }
    await update;
  } finally {
    observing.abort();
  }
  if (registration.active && registration.active !== active) {
    return "repaired";
  }
  return registration.waiting ? "waiting" : "unavailable";
}

function showRecoveryDialog(
  retry: () => Promise<RetryResult>,
  interruptedRetirement: () => boolean
): void {
  if (document.querySelector("dialog[data-muse-recovery]")) {
    return;
  }
  const style = document.createElement("style");
  style.textContent = RECOVERY_STYLE;
  document.head.append(style);
  const dialog = document.createElement("dialog");
  dialog.setAttribute("data-muse-recovery", "");
  dialog.setAttribute("aria-labelledby", "muse-recovery-title");
  dialog.innerHTML = `<section><h1 id="muse-recovery-title">Connect to open Muse</h1>
  <p role="status"></p><button type="button" autofocus>Retry</button></section>`;
  const status = dialog.querySelector("p");
  const button = dialog.querySelector("button");
  if (!(status && button)) {
    return;
  }
  status.textContent = interruptedRetirement()
    ? REJECTED_RETIREMENT
    : UNAVAILABLE;
  dialog.addEventListener("cancel", (event) => event.preventDefault());
  button.addEventListener("click", async () => {
    if (button.disabled) {
      return;
    }
    button.disabled = true;
    status.textContent = "Checking connection…";
    const result = await retry().catch(() => "unavailable");
    if (result === "repaired") {
      return;
    }
    status.textContent =
      result === "waiting"
        ? WAITING
        : interruptedRetirement()
          ? REJECTED_RETIREMENT
          : UNAVAILABLE;
    button.disabled = false;
    button.focus();
  });
  document.body.append(dialog);
  dialog.showModal();
}

export function installMuseShellRecovery(
  showImmediately = false,
  retryOnline = repairAndUpdate,
  reload = () => window.location.reload(),
  onPreloadFailure = () => false
): () => void {
  let retryGate: RetryGate | null = null;
  let requested = false;

  const show = () => {
    if (requested) {
      return;
    }
    requested = true;
    const mount = () =>
      showRecoveryDialog(
        async () => {
          if (
            retryGate &&
            !(await withinRetryDeadline(
              retryGate().then(() => true),
              false
            ))
          ) {
            return "unavailable";
          }
          const result = await retryOnline();
          if (result === "repaired") {
            reload();
          }
          return result;
        },
        () => retryGate !== null
      );
    if (document.body) {
      mount();
    } else {
      document.addEventListener("DOMContentLoaded", mount, { once: true });
    }
  };

  window.addEventListener(
    "error",
    (event) => {
      if (
        event.target instanceof HTMLScriptElement &&
        event.target.hasAttribute(MUSE_SHELL_ENTRY_ATTRIBUTE)
      ) {
        show();
      }
    },
    { capture: true }
  );
  window.addEventListener("vite:preloadError", (event) => {
    const error = "payload" in event ? event.payload : null;
    if (
      (error instanceof TypeError && CHUNK_LOAD_FAILURE.test(error.message)) ||
      (error instanceof Error &&
        error.message.startsWith("Unable to preload CSS for "))
    ) {
      event.preventDefault();
      if (!onPreloadFailure()) {
        show();
      }
    }
  });
  window.addEventListener(MUSE_SHELL_FAILURE, (event) => {
    if (event instanceof CustomEvent) {
      const action: unknown = event.detail;
      if (typeof action === "function") {
        retryGate = async () => action();
      }
    }
    show();
  });
  if (showImmediately) {
    show();
  }
  return show;
}

if (typeof __MUSE_INLINE_SHELL_RECOVERY__ !== "undefined") {
  installMuseShellRecovery(__MUSE_INLINE_SHELL_RECOVERY__ === "retry-page");
}
