/**
 * Returns whether `pid` refers to a live process. `EPERM` means the process
 * exists but belongs to another user — still live for owner-lock purposes.
 */
export function isPidLive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (cause) {
    if (cause instanceof Error && "code" in cause && cause.code === "ESRCH") {
      return false;
    }
    return true;
  }
}
