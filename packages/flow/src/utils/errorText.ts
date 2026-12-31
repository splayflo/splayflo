/** The message of a thrown value, for a log line or a reason a person reads. */
export function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
