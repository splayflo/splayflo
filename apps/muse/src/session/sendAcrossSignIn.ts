import type { AuthAttempt, SessionPort } from "./types";

type SendAcrossSignInArgs<Reply> = {
  session: Pick<
    SessionPort,
    "captureAuthAttempt" | "reportAuthLoss" | "waitForSignIn"
  >;
  /** The run's own signal. Stop ends the wait; nothing else does. */
  signal: AbortSignal | undefined;
  /** Sends the request once. Each call starts its own deadlines. */
  send: (
    signal: AbortSignal,
    attempt: AuthAttempt | undefined
  ) => Promise<Reply>;
  /** True when the reply means the server refused the request for sign-in. */
  refused: (
    reply: Reply,
    attempt: AuthAttempt | undefined
  ) => boolean | Promise<boolean>;
};

/**
 * Sends a request; when the server refuses it for sign-in, waits until this
 * tab's person is signed in again and sends the same request again. The wait
 * sits outside the request and its deadlines: a request helper would cut it
 * off at 15 to 30 s and report a network failure. Null when the run's signal
 * ended the wait.
 */
export async function sendAcrossSignIn<Reply>({
  session,
  signal,
  send,
  refused,
}: SendAcrossSignInArgs<Reply>): Promise<Reply | null> {
  const runSignal = signal ?? new AbortController().signal;
  while (!runSignal.aborted) {
    const attempt = session.captureAuthAttempt?.();
    if (attempt === null) {
      try {
        await session.waitForSignIn(runSignal, null);
      } catch {
        return null;
      }
      continue;
    }
    const requestSignal =
      attempt === undefined
        ? runSignal
        : AbortSignal.any([runSignal, attempt.signal]);
    const reply = await send(requestSignal, attempt);
    if (!(await refused(reply, attempt))) {
      return attempt?.signal.aborted ? null : reply;
    }
    if (attempt !== undefined) {
      session.reportAuthLoss?.(attempt);
    }
    try {
      await session.waitForSignIn(runSignal, attempt);
    } catch {
      return null;
    }
  }
  return null;
}
