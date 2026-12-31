import type { RefusalRecorder } from "./types";

/**
 * The synced kind's `onRefused(personId, hash)` for its media (sync spec
 * §11: "the synced kind passes one that adds the hash to that person's
 * `refusedFiles`"). The upload pass calls it after it dropped the file's
 * queue entry, and a callback that throws would end the pass with the file
 * never reported again, so it never throws: it starts `record`, whose
 * failure, at once or later, is logged, and then tells the app (`notify`,
 * the app's own `onRefused`; one that throws is logged). `recorded()`
 * resolves once every record started so far has settled, so a count read
 * after it holds every refusal reported before it, the one the app is
 * hearing included.
 */
export function createRefusalRecorder({
  record,
  notify,
}: {
  record: (personId: string, hash: string) => Promise<void>;
  notify?: (personId: string, hash: string) => void;
}): RefusalRecorder {
  const writing = new Set<Promise<void>>();
  return {
    onRefused: (personId, hash) => {
      const write = Promise.resolve()
        .then(() => record(personId, hash))
        .catch((error: unknown) => {
          console.warn(
            `flow: the refused file ${hash} could not be recorded for ${personId}`,
            error
          );
        });
      writing.add(write);
      write.then(() => {
        writing.delete(write);
      });
      try {
        notify?.(personId, hash);
      } catch (error) {
        console.warn(
          `flow: the app's onRefused threw for ${hash}; the refusal is still recorded`,
          error
        );
      }
    },
    recorded: async () => {
      await Promise.all([...writing]);
    },
  };
}
