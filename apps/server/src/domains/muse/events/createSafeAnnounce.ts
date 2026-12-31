import { logEvent } from "@/core/logEvent";
import { getErrorMessage } from "@/utils/getErrorMessage";

/**
 * `announce` that never throws. A ring is called right after a job write, so
 * a ring that fails (the store closed at shutdown, a busy read) is logged and
 * the write it followed stands.
 */
export function createSafeAnnounce(
  announce: (jobId: string) => void
): (jobId: string) => void {
  return (jobId) => {
    try {
      announce(jobId);
    } catch (cause) {
      logEvent("WARNING", `job ring failed ${jobId}`, {
        error: getErrorMessage(cause),
      });
    }
  };
}
