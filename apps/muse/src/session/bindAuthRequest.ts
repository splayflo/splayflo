import type { SessionPort } from "./types";

export type RequestAuthentication = Pick<
  SessionPort,
  "captureAuthAttempt" | "reportAuthLoss"
>;

/** Capture the live attempt before starting I/O; a late 401 belongs to that attempt. */
export function bindAuthRequest(
  session: RequestAuthentication | undefined,
  signal: AbortSignal,
  personId: string | null
) {
  const attempt = session?.captureAuthAttempt?.();
  if (
    attempt === null ||
    (attempt !== undefined && attempt.personId !== personId)
  ) {
    return null;
  }
  return {
    signal:
      attempt === undefined
        ? signal
        : AbortSignal.any([attempt.signal, signal]),
    observe(status: number) {
      if (status === 401 && attempt !== undefined) {
        session?.reportAuthLoss?.(attempt);
      }
    },
  };
}
