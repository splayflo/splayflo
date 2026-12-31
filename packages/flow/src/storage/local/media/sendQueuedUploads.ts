import { MEDIA_MISSING_MAX_HASHES } from "@splayflo/wire";
import type {
  LockManagerLike,
  MediaRemote,
  UploadPassResult,
} from "@/storage/types";
import { readDueUploads } from "./readDueUploads";
import { readNextRetryAt } from "./readNextRetryAt";
import { settleUploads } from "./settleUploads";
import type { MediaStores } from "./types";
import { uploadQueuedFile } from "./uploadQueuedFile";
import { uploadQueueKey } from "./uploadQueueKey";

/**
 * The body of one upload pass for the signed-in person (media store spec
 * §5): read a batch of due entries, ask the server which it lacks, drop the
 * ones it holds, send the others one at a time, and go again until nothing
 * due is left. It ends early when `missing` fails, on a `signed-out` or
 * `server-full` rejection, and after two failed uploads in a row. Never rejects: any error ends the pass `stopped`, logged, with
 * the entry it was on as it was.
 */
export async function sendQueuedUploads(input: {
  stores: MediaStores;
  remote: MediaRemote;
  locks: LockManagerLike | null;
  now: () => number;
  personId: string;
  onRefused?: (personId: string, hash: string) => void;
}): Promise<UploadPassResult> {
  const { stores, remote, locks, personId } = input;
  const signal = new AbortController().signal;
  const counts = {
    sent: 0,
    alreadyHeld: 0,
    refused: 0,
    gone: 0,
    failed: 0,
    parked: 0,
  };
  const stopped = (): UploadPassResult => ({
    ran: true,
    ...counts,
    stopped: true,
    nextRetryAt: null,
  });
  const handled = new Set<string>();
  // Failed and parked uploads in a row, with nothing sent, refused or gone
  // between: at two the pass ends, so one slow uplink is not spent on a
  // server that keeps failing.
  let failuresInARow = 0;

  try {
    for (;;) {
      const batch = await readDueUploads({
        stores,
        personId,
        now: input.now(),
        skip: handled,
        limit: MEDIA_MISSING_MAX_HASHES,
      });
      if (batch.length === 0) {
        break;
      }
      for (const entry of batch) {
        handled.add(uploadQueueKey(entry.personId, entry.hash));
      }

      let missing: ReadonlySet<string>;
      try {
        missing = new Set(
          await remote.missing(
            batch.map((entry) => entry.hash),
            signal
          )
        );
      } catch (error) {
        console.warn(
          "flow: the server could not say which files it lacks; a later pass asks again",
          error
        );
        return stopped();
      }

      // A put of the same bytes since the batch was read keeps its newer
      // entry, which a later pass asks about: only the drops count.
      counts.alreadyHeld += await settleUploads({
        stores,
        locks,
        settlements: batch
          .filter((entry) => !missing.has(entry.hash))
          .map((entry) => ({ entry, change: "drop" })),
      });

      for (const entry of batch.filter((each) => missing.has(each.hash))) {
        const step = await uploadQueuedFile({ ...input, entry, signal });
        if (step === "stop") {
          return stopped();
        }
        if (step === "kept") {
          continue;
        }
        counts[step] += 1;
        failuresInARow =
          step === "failed" || step === "parked" ? failuresInARow + 1 : 0;
        if (failuresInARow === 2) {
          return stopped();
        }
      }
    }
    return {
      ran: true,
      ...counts,
      stopped: false,
      nextRetryAt: await readNextRetryAt({
        stores,
        personId,
        locks,
        now: input.now,
      }),
    };
  } catch (error) {
    console.warn(
      "flow: the media upload pass stopped; a later pass goes on",
      error
    );
    return stopped();
  }
}
