import { type LogLevel, logEvent } from "./logEvent";

function log(
  level: LogLevel,
  request: Pick<Request, "method" | "url">,
  message: string,
  context?: Record<string, unknown>
) {
  const path = URL.parse(request.url)?.pathname ?? "[unknown]";
  const write = {
    INFO: console.info,
    WARNING: console.warn,
    ERROR: console.error,
  }[level];
  logEvent(level, `${request.method} ${path} ${message}`, context, write);
}

/** Keep application messages on their original console channels. */
export const serverLogger = {
  log,
  info(request: Request, message: string) {
    log("INFO", request, message);
  },
  error(request: Request, message: string, context: Record<string, unknown>) {
    log("ERROR", request, message, context);
  },
};
