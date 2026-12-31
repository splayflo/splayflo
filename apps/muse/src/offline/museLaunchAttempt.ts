export const MUSE_STARTUP_DEADLINE_MS = 15_000;
export const MUSE_CANVAS_DEADLINE_MS = 30_000;

type LaunchDocument = {
  historyMarker?: string;
  canvasId?: string;
  authorizeMount?(): Promise<void>;
};

/** The shared bootstrap/entry contract for one document load. */
export type MuseLaunchAttempt = LaunchDocument & {
  signal: AbortSignal;
  shellReady(): void;
  canvasAdmitted(): void;
  canvasReady(canvasId: string): void;
  terminalReady(): void;
  isOpeningCanvas(canvasId: string): boolean;
};

export function museLaunchCanvasId(pathname: string): string | undefined {
  const match = /^\/flow\/([^/]+)\/?$/.exec(pathname)?.[1];
  try {
    return match ? decodeURIComponent(match) : undefined;
  } catch {
    return undefined;
  }
}

export function createMuseLaunchAttempt({
  startupMs,
  canvasMs,
  onReady,
  recover,
}: {
  startupMs: number;
  canvasMs: number;
  onReady(): void;
  recover(): void;
}) {
  const lifetime = new AbortController();
  let target: LaunchDocument = {};
  let phase: "starting" | "session" | "canvas" | "ready" = "starting";
  let admitted = false;
  let rendered = false;
  let terminal = false;
  let timer = setTimeout(fail, startupMs);

  function finish(): void {
    if (lifetime.signal.aborted || phase === "starting" || phase === "ready") {
      return;
    }
    clearTimeout(timer);
    phase = "ready";
    onReady();
  }

  function waitForCanvas(): void {
    if (phase !== "session" || lifetime.signal.aborted) {
      return;
    }
    if (terminal || (admitted && (!target.canvasId || rendered))) {
      finish();
    } else if (admitted) {
      phase = "canvas";
      timer = setTimeout(fail, canvasMs);
    }
  }

  function fail(): boolean {
    if (phase === "ready") {
      return false;
    }
    if (!lifetime.signal.aborted) {
      dispose();
      recover();
    }
    return true;
  }

  function dispose(): void {
    clearTimeout(timer);
    lifetime.abort();
  }

  const attempt: MuseLaunchAttempt = {
    signal: lifetime.signal,
    get historyMarker() {
      return target.historyMarker;
    },
    get canvasId() {
      return target.canvasId;
    },
    get authorizeMount() {
      return target.authorizeMount;
    },
    isOpeningCanvas(canvasId) {
      return (
        canvasId === target.canvasId &&
        phase !== "ready" &&
        !lifetime.signal.aborted
      );
    },
    shellReady() {
      if (phase === "starting" && !lifetime.signal.aborted) {
        clearTimeout(timer);
        phase = "session";
        waitForCanvas();
      }
    },
    canvasAdmitted() {
      admitted = true;
      waitForCanvas();
    },
    canvasReady(canvasId) {
      if (canvasId === target.canvasId) {
        rendered = true;
        if (admitted) {
          finish();
        }
      }
    },
    terminalReady() {
      terminal = true;
      finish();
    },
  };
  return {
    attempt,
    fail,
    dispose,
    configure(document: LaunchDocument) {
      target = document;
    },
  };
}
