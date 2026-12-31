import {
  MUSE_OFFLINE_PROTOCOL,
  readOfflineAdmission,
} from "@/offline/createOfflineAdmission";
import {
  createMuseLaunchAttempt,
  MUSE_CANVAS_DEADLINE_MS,
  MUSE_STARTUP_DEADLINE_MS,
  type MuseLaunchAttempt,
  museLaunchCanvasId,
} from "@/offline/museLaunchAttempt";
import {
  isMuseShellBuildId,
  isMuseShellLaunch,
  isMuseShellObject,
  isMuseShellRevision,
  MUSE_SHELL_BUILD_META,
  MUSE_SHELL_LAUNCH,
  type MuseShellLaunch,
} from "@/offline/museShellProtocol";
import {
  continueMuseCurrentLaunch,
  hasMuseTabSelection,
  initializeMuseUpdateTab,
  type MuseSelectionScope,
  type MuseTabSelection,
  markMusePendingLaunchReady,
  readMuseCurrentLaunch,
  readMuseUpdateTab,
  selectedMuseBuild,
  selectPreviousMuseBuild,
  settleMuseCurrentLaunch,
  settleMusePendingLaunch,
} from "@/offline/museUpdateTab";
import { requestMuseShellLaunch } from "@/offline/requestMuseShellLaunch";
import {
  installMuseShellRecovery,
  type MuseLaunchRecoveryActions,
  showMuseLaunchRecovery,
} from "./museShellRecovery";

const RETIREMENT_READ_DEADLINE_MS = 5000;
export const MUSE_SHELL_DESCRIPTOR_ID = "muse-shell-launch";

type EmbeddedShell = {
  buildId: string;
  liveRevision: number;
  launch: MuseShellLaunch;
};

function decodeEmbeddedShell(data: unknown): EmbeddedShell | null {
  return isMuseShellObject(data) &&
    isMuseShellBuildId(data.buildId) &&
    isMuseShellRevision(data.liveRevision) &&
    isMuseShellLaunch(data.launch)
    ? {
        buildId: data.buildId,
        liveRevision: data.liveRevision,
        launch: data.launch,
      }
    : null;
}

type LaunchWindow = Pick<ServiceWorker, "postMessage">;
type RetirementState = "current" | "retired" | "unknown";

async function retirementState(): Promise<RetirementState> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      readOfflineAdmission(window.indexedDB).then((record) =>
        (record?.retiredThroughProtocol ?? 0) >= MUSE_OFFLINE_PROTOCOL
          ? "retired"
          : "current"
      ),
      new Promise<"unknown">((resolve) => {
        timer = setTimeout(
          () => resolve("unknown"),
          RETIREMENT_READ_DEADLINE_MS
        );
      }),
    ]);
  } catch {
    return "unknown";
  } finally {
    clearTimeout(timer);
  }
}

function currentController(): ServiceWorker | null {
  return navigator.serviceWorker?.controller ?? null;
}

function setTheme(): void {
  let preference = "system";
  try {
    preference = localStorage.getItem("theme") ?? preference;
  } catch {
    // The system theme is still available when storage is disabled.
  }
  const theme =
    preference === "system"
      ? window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light"
      : preference;
  document.documentElement.setAttribute("data-theme", theme);
  document.documentElement.classList.toggle("dark", theme === "dark");
}

function applyShell(
  { buildId, launch }: EmbeddedShell,
  signal: AbortSignal
): Promise<unknown> {
  document.title = launch.title;
  const buildMeta = document.createElement("meta");
  buildMeta.name = MUSE_SHELL_BUILD_META;
  buildMeta.content = buildId;
  document.head.append(buildMeta);
  for (const spec of launch.links) {
    const link = document.createElement("link");
    link.rel = spec.rel;
    link.href = spec.href;
    if (spec.type) {
      link.type = spec.type;
    }
    if (spec.sizes) {
      link.sizes.value = spec.sizes;
    }
    document.head.append(link);
  }
  for (const href of launch.preloads) {
    const link = document.createElement("link");
    link.rel = "modulepreload";
    link.crossOrigin = "anonymous";
    link.href = href;
    document.head.append(link);
  }
  return Promise.all(
    launch.styles.map((href) => {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.crossOrigin = "anonymous";
      link.href = href;
      const settled = new Promise<void>((resolve, reject) => {
        link.addEventListener("load", () => resolve(), { once: true, signal });
        link.addEventListener(
          "error",
          () => reject(new Error("Muse stylesheet could not be loaded")),
          { once: true, signal }
        );
        signal.addEventListener("abort", () => reject(signal.reason), {
          once: true,
        });
      });
      document.head.append(link);
      return settled;
    })
  );
}

type LauncherOptions = {
  controller?(): LaunchWindow | null;
  retireState?(): Promise<RetirementState>;
  online?(): boolean;
  request?: typeof requestMuseShellLaunch;
  apply?: typeof applyShell;
  importEntry?(entry: string): Promise<unknown>;
  showRecovery?(actions?: MuseLaunchRecoveryActions): void;
  reload?(): void;
  startupMs?: number;
  canvasMs?: number;
};

function hasStart(
  value: unknown
): value is { startMuse(attempt: MuseLaunchAttempt): Promise<void> } {
  return isMuseShellObject(value) && typeof value.startMuse === "function";
}

export function launchMuseShell(
  embedded: EmbeddedShell,
  showNormalRecovery: () => void,
  {
    controller = currentController,
    retireState = retirementState,
    online = () => navigator.onLine,
    request = requestMuseShellLaunch,
    apply = applyShell,
    importEntry = (entry) => import(/* @vite-ignore */ entry),
    showRecovery = (actions) => {
      if (actions) {
        showMuseLaunchRecovery(actions);
      } else {
        showNormalRecovery();
      }
    },
    reload = () => window.location.reload(),
    startupMs = MUSE_STARTUP_DEADLINE_MS,
    canvasMs = MUSE_CANVAS_DEADLINE_MS,
  }: LauncherOptions = {}
) {
  const href = window.location.href;
  const currentLaunch = readMuseCurrentLaunch();
  let selection = readMuseUpdateTab();
  let worker: LaunchWindow | null = null;
  let bindRequested = false;
  let departed = false;
  const isCurrent = (
    selected: MuseTabSelection,
    scope: MuseSelectionScope = "entry"
  ) =>
    (scope === "tab" || window.location.href === href) &&
    hasMuseTabSelection(selected, scope);

  const recover = () => {
    const failedSelection = selection;
    if (!failedSelection) {
      showRecovery();
      return;
    }
    const choose = async (choice: "retry" | "previous" | "current") => {
      if (!isCurrent(failedSelection)) {
        return false;
      }
      const floor = await retireState();
      if (departed || !isCurrent(failedSelection)) {
        return false;
      }
      if (choice === "current" || floor === "retired") {
        if (!continueMuseCurrentLaunch(failedSelection)) {
          return false;
        }
        if (failedSelection.kind === "pending") {
          await request(controller(), {
            type: MUSE_SHELL_LAUNCH,
            action: "release",
            attemptId: failedSelection.launch.attemptId,
            outcome: "cancel",
          }).catch(console.error);
        }
      } else if (floor !== "current") {
        return false;
      } else if (
        choice === "previous" &&
        !selectPreviousMuseBuild(failedSelection)
      ) {
        return false;
      }
      if (departed || window.location.href !== href) {
        return false;
      }
      reload();
      return true;
    };
    showRecovery({
      retry: () => choose("retry"),
      previous:
        failedSelection.kind === "pending" &&
        !failedSelection.launch.usePrevious
          ? () => choose("previous")
          : undefined,
      current: () => choose("current"),
    });
  };

  const releaseIfReady = async () => {
    const selected = selection;
    if (!selected) {
      if (currentLaunch) {
        settleMuseCurrentLaunch(currentLaunch);
      }
      return;
    }
    if (selected.kind === "pending") {
      markMusePendingLaunchReady(selected);
    }
    if (!(await canUseSelectedBuild(selected, "tab"))) {
      return;
    }
    const reply = await request(
      worker,
      {
        type: MUSE_SHELL_LAUNCH,
        action: "release",
        attemptId: selected.launch.attemptId,
        outcome: "complete",
      },
      signal
    );
    const stillCurrent = await canUseSelectedBuild(selected, "tab");
    if (stillCurrent && reply?.ok && selected.kind === "pending") {
      settleMusePendingLaunch(selected);
    }
  };

  const startup = createMuseLaunchAttempt({
    startupMs,
    canvasMs,
    onReady: () => {
      releaseIfReady().catch((error: unknown) => {
        if (!signal.aborted) {
          console.error(error);
        }
      });
    },
    recover,
  });
  const { attempt } = startup;
  const { signal } = attempt;

  const checkRetirement = async (
    selected: MuseTabSelection,
    scope: MuseSelectionScope = "entry"
  ): Promise<void> => {
    const floor = await retireState();
    signal.throwIfAborted();
    if (floor === "retired" && isCurrent(selected, scope)) {
      if (!continueMuseCurrentLaunch(selected, scope)) {
        throw new Error("The retired Muse selection could not be cleared");
      }
      selection = null;
      // The navigation may have returned cached HTML before retirement
      // committed. Give the worker a fresh document and do not import it.
      startup.dispose();
      reload();
      signal.throwIfAborted();
    }
    if (floor !== "current") {
      throw new Error("Muse offline retirement state could not be checked");
    }
  };

  const canUseSelectedBuild = async (
    selected: MuseTabSelection,
    scope: MuseSelectionScope = "entry"
  ): Promise<boolean> => {
    if (signal.aborted || !isCurrent(selected, scope)) {
      return false;
    }
    await checkRetirement(selected, scope);
    return (
      !signal.aborted && controller() === worker && isCurrent(selected, scope)
    );
  };

  const authorizeMount = async (): Promise<void> => {
    if (selection && !(await canUseSelectedBuild(selection))) {
      throw new Error("Muse offline launch proof expired before startup");
    }
    if (
      currentLaunch &&
      readMuseCurrentLaunch()?.entryKey !== currentLaunch.entryKey
    ) {
      throw new Error("The Muse recovery entry changed before startup");
    }
  };

  const prepare = async (): Promise<EmbeddedShell> => {
    if (selection) {
      await checkRetirement(selection);
    }
    const exact = selection && selectedMuseBuild(selection);
    if (exact && exact.liveRevision !== embedded.liveRevision) {
      throw new Error("Incompatible Muse shell");
    }
    const { buildId, liveRevision, attemptId } = exact ?? {
      ...embedded,
      attemptId: undefined,
    };
    worker = controller();
    if (worker) {
      bindRequested = true;
      const answer = await request(
        worker,
        {
          type: MUSE_SHELL_LAUNCH,
          action: "bind",
          buildId,
          liveRevision,
          ...(attemptId ? { attemptId } : {}),
        },
        signal
      );
      signal.throwIfAborted();
      if (
        answer?.ok &&
        answer.buildId === buildId &&
        answer.launch &&
        controller() === worker
      ) {
        await authorizeMount();
        return { buildId, liveRevision, launch: answer.launch };
      }
    }
    // Fresh online documents and pre-feature controllers use the embedded entry.
    if (!(exact || (worker && !online()))) {
      return embedded;
    }
    if (selection) {
      await checkRetirement(selection);
    }
    throw new Error("Muse could not bind the selected build");
  };

  const start = async () => {
    const picked = await prepare();
    signal.throwIfAborted();
    const canvasId =
      selection || currentLaunch
        ? museLaunchCanvasId(window.location.pathname)
        : undefined;
    if (
      selection?.kind === "pending" &&
      (!(selection.launch.ready || canvasId) || window.location.href !== href)
    ) {
      throw new Error("The Muse update canvas changed before startup");
    }
    startup.configure({
      historyMarker: initializeMuseUpdateTab(),
      canvasId,
      authorizeMount,
    });
    await apply(picked, signal);
    signal.throwIfAborted();
    const entry = await importEntry(picked.launch.entry);
    signal.throwIfAborted();
    if (!hasStart(entry)) {
      throw new Error("Muse entry does not expose startup");
    }
    await authorizeMount();
    signal.throwIfAborted();
    await entry.startMuse(attempt);
  };

  const onHide = (event: PageTransitionEvent) => {
    if (event.persisted) {
      return;
    }
    departed = true;
    if (bindRequested) {
      request(controller() ?? worker, {
        type: MUSE_SHELL_LAUNCH,
        action: "unbind",
      }).catch(console.error);
    }
    startup.dispose();
    window.removeEventListener("pagehide", onHide);
  };
  window.addEventListener("pagehide", onHide);
  start().catch((error: unknown) => {
    if (!signal.aborted) {
      console.error(error);
      startup.fail();
    }
  });
  return startup.fail;
}

declare const __MUSE_INLINE_SHELL_LAUNCHER__: true;
if (typeof __MUSE_INLINE_SHELL_LAUNCHER__ !== "undefined") {
  setTheme();
  let failExactLaunch: (() => boolean) | undefined;
  const recover = installMuseShellRecovery(
    false,
    undefined,
    undefined,
    () => failExactLaunch?.() ?? false
  );
  try {
    const raw = document.getElementById(MUSE_SHELL_DESCRIPTOR_ID)?.textContent;
    const shell = raw && decodeEmbeddedShell(JSON.parse(raw));
    if (!shell) {
      throw new Error("Muse shell descriptor is missing");
    }
    failExactLaunch = launchMuseShell(shell, recover);
  } catch {
    recover();
  }
}
