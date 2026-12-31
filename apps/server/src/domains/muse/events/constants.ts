/** How often an open job event stream writes its keep-alive line. */
export const JOB_EVENTS_PING_MS = 10_000;

/** A comment line: no event, only bytes that prove the line is alive. */
export const PING_LINE = ": still here\n\n";
