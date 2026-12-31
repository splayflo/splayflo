import type { LockManagerLike } from "@/storage/types";

export function localGenerationReservationLockName(
  personId: string,
  reservationId: string
): string {
  return `flow:generation-target:${encodeURIComponent(personId)}:${encodeURIComponent(reservationId)}`;
}

/** Keeps a live tab's local edit distinguishable from an abandoned reservation. */
export async function holdLocalGenerationReservation(
  locks: LockManagerLike,
  personId: string,
  reservationId: string
): Promise<() => Promise<void>> {
  const started = Promise.withResolvers<void>();
  const finish = Promise.withResolvers<void>();
  const held = locks.request(
    localGenerationReservationLockName(personId, reservationId),
    { ifAvailable: true },
    async (lock) => {
      if (lock === null) {
        throw new Error(
          "The browser could not track this generation reservation"
        );
      }
      started.resolve();
      await finish.promise;
    }
  );
  held.catch(started.reject);
  await started.promise;
  return async () => {
    finish.resolve();
    await held;
  };
}
