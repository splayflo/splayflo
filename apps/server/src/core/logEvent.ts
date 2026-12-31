export type LogLevel = "INFO" | "WARNING" | "ERROR";

/**
 * One log line, by default on stdout: `<ISO timestamp> <LEVEL> <message> <JSON context?>`.
 * The request logger and job events both write through it, so a single grep
 * finds a request and what it caused.
 */
export function logEvent(
  level: LogLevel,
  message: string,
  context?: Record<string, unknown>,
  write: (line: string) => void = console.log
): void {
  const line = `${new Date().toISOString()} ${level} ${message}`;
  write(context === undefined ? line : `${line} ${JSON.stringify(context)}`);
}
