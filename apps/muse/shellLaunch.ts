import {
  isMuseShellBuildId,
  isMuseShellFilePath,
  isMuseShellLaunch,
  isMuseShellObject,
  isMuseShellRevision,
  MUSE_SHELL_LAUNCH,
  type MuseShellBuild,
  type MuseShellFile,
  type MuseShellLaunchRequest,
} from "@/offline/museShellProtocol";

function isShellFile(value: unknown): value is MuseShellFile {
  return (
    isMuseShellObject(value) &&
    isMuseShellFilePath(value.path) &&
    typeof value.digest === "string" &&
    /^[\da-f]{64}$/.test(value.digest)
  );
}

export function isVerifiedShellManifest(
  value: unknown
): value is MuseShellBuild {
  if (
    !(
      isMuseShellObject(value) &&
      isMuseShellBuildId(value.id) &&
      Array.isArray(value.files) &&
      value.files.every(isShellFile)
    )
  ) {
    return false;
  }
  const paths = new Set(value.files.map((file) => file.path));
  if (paths.size !== value.files.length || !paths.has("/index.html")) {
    return false;
  }
  if (value.liveRevision === undefined && value.launch === undefined) {
    return true;
  }
  if (
    !(
      isMuseShellRevision(value.liveRevision) && isMuseShellLaunch(value.launch)
    )
  ) {
    return false;
  }
  const { entry, styles, preloads, links } = value.launch;
  return [
    entry,
    ...styles,
    ...preloads,
    ...links.map((link) => link.href),
  ].every((path) => paths.has(path));
}

export function decodeLaunchRequest(
  value: unknown
): MuseShellLaunchRequest | null {
  if (!isMuseShellObject(value) || value.type !== MUSE_SHELL_LAUNCH) {
    return null;
  }
  const {
    type,
    action,
    sourceBuildId,
    targetBuildId,
    liveRevision,
    attemptId,
  } = value;
  switch (action) {
    case "supports":
    case "reserve":
      if (
        !(
          isMuseShellBuildId(sourceBuildId) && isMuseShellBuildId(targetBuildId)
        ) ||
        sourceBuildId === targetBuildId ||
        !isMuseShellRevision(liveRevision)
      ) {
        return null;
      }
      if (action === "supports") {
        return { type, action, sourceBuildId, targetBuildId, liveRevision };
      }
      return isMuseShellBuildId(attemptId)
        ? {
            type,
            action,
            sourceBuildId,
            targetBuildId,
            liveRevision,
            attemptId,
          }
        : null;
    case "bind": {
      const { buildId } = value;
      if (
        !(isMuseShellBuildId(buildId) && isMuseShellRevision(liveRevision)) ||
        (attemptId !== undefined && !isMuseShellBuildId(attemptId))
      ) {
        return null;
      }
      return { type, action, buildId, liveRevision, attemptId };
    }
    case "release": {
      const { outcome } = value;
      return isMuseShellBuildId(attemptId) &&
        (outcome === "cancel" || outcome === "complete")
        ? { type, action, attemptId, outcome }
        : null;
    }
    case "unbind":
      return { type, action };
    default:
      return null;
  }
}
