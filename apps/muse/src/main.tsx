import type { MuseLaunchAttempt } from "@/offline/museLaunchAttempt";

let started = false;

/** The production entry is safe to import before this document may start. */
export async function startMuse(attempt?: MuseLaunchAttempt): Promise<void> {
  if (started || attempt?.signal.aborted) {
    return;
  }
  started = true;
  const { mountMuse } = await import("./mountMuse");
  if (!attempt?.signal.aborted) {
    await attempt?.authorizeMount?.();
  }
  if (!attempt?.signal.aborted) {
    mountMuse(attempt);
  }
}
