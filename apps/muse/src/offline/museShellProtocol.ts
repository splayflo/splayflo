export const MUSE_WORKER_PATH = "/muse-sw.js";
export const MUSE_SHELL_CACHE_PREFIX = "muse-shell:";
export const MUSE_SHELL_BUILD_META = "muse-shell-build";
export const MUSE_SHELL_PROTOCOL_META = "muse-offline-protocol";
export const MUSE_SHELL_PROTOCOL_HEADER = "X-Muse-Offline-Protocol";
export const MUSE_SHELL_STATUS = "muse:shell-status";
export const MUSE_SHELL_REPAIR = "muse:shell-repair";
export const MUSE_SHELL_FAILURE = "muse:shell-failure";
export const MUSE_SHELL_ENTRY_ATTRIBUTE = "data-muse-shell-entry";
export const MUSE_SHELL_LAUNCH = "muse:shell-launch";
// Bump when builds cannot safely share bootstrap, storage, or persisted writes.
export const MUSE_SHELL_LIVE_REVISION = 2;

export type MuseShellStatus = {
  buildId: string | null;
  complete: boolean;
  olderWindows: boolean;
  liveRevision?: number;
};

export type MuseShellStatusRequest = {
  type: typeof MUSE_SHELL_STATUS;
  buildId: string;
  // The caller queried registration.waiting after it reached "installed".
  candidate?: true;
};

export type MuseShellBuild = {
  id: string;
  files: readonly MuseShellFile[];
  liveRevision?: number;
  launch?: MuseShellLaunch;
};

export type MuseShellFile = {
  path: string;
  digest: string;
};

export type MuseShellLaunchLink = {
  rel: "icon" | "apple-touch-icon" | "manifest";
  href: string;
  type?: string;
  sizes?: string;
};

export type MuseShellLaunch = {
  entry: string;
  styles: readonly string[];
  preloads: readonly string[];
  title: string;
  links: readonly MuseShellLaunchLink[];
};

type MuseShellLaunchPair = {
  sourceBuildId: string;
  targetBuildId: string;
  liveRevision: number;
};

export type MuseShellLaunchRequest = { type: typeof MUSE_SHELL_LAUNCH } & (
  | ({ action: "supports" } & MuseShellLaunchPair)
  | ({ action: "reserve"; attemptId: string } & MuseShellLaunchPair)
  | {
      action: "bind";
      buildId: string;
      liveRevision: number;
      // The same token authorizes a pending launch and its completed selection.
      attemptId?: string;
    }
  | { action: "release"; attemptId: string; outcome: "cancel" | "complete" }
  | { action: "unbind" }
);

export type MuseShellLaunchReply =
  | { ok: false }
  | { ok: true; buildId?: never; launch?: never }
  | { ok: true; buildId: string; launch: MuseShellLaunch };

export function isMuseShellObject(
  value: unknown
): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isMuseShellBuildId(value: unknown): value is string {
  return typeof value === "string" && /^[a-z0-9-]{1,128}$/.test(value);
}

export function isMuseShellRevision(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

export function isMuseShellFilePath(path: unknown): path is string {
  return (
    typeof path === "string" &&
    /^\/(?:[A-Za-z0-9_.-]+\/)*[A-Za-z0-9_.-]+$/.test(path) &&
    !path.split("/").some((part) => part === "." || part === "..") &&
    !/^\/(api|openapi|p)(\/|$)/.test(path) &&
    path !== MUSE_WORKER_PATH
  );
}

function isLaunchLink(value: unknown): value is MuseShellLaunchLink {
  return (
    isMuseShellObject(value) &&
    (value.rel === "icon" ||
      value.rel === "apple-touch-icon" ||
      value.rel === "manifest") &&
    isMuseShellFilePath(value.href) &&
    (value.type === undefined || typeof value.type === "string") &&
    (value.sizes === undefined || typeof value.sizes === "string")
  );
}

function isAssetList(value: unknown, extension: string): value is string[] {
  return (
    Array.isArray(value) &&
    value.every(
      (path: unknown) =>
        isMuseShellFilePath(path) &&
        path.startsWith("/assets/") &&
        path.endsWith(extension)
    )
  );
}

export function isMuseShellLaunch(value: unknown): value is MuseShellLaunch {
  return (
    isMuseShellObject(value) &&
    isMuseShellFilePath(value.entry) &&
    value.entry.startsWith("/assets/") &&
    value.entry.endsWith(".js") &&
    isAssetList(value.styles, ".css") &&
    isAssetList(value.preloads, ".js") &&
    typeof value.title === "string" &&
    Array.isArray(value.links) &&
    value.links.every(isLaunchLink) &&
    value.links.filter((link) => link.rel === "manifest").length === 1 &&
    value.links.some(
      (link) => link.rel === "manifest" && link.href.endsWith(".webmanifest")
    )
  );
}
