import { isRecord, isString } from "@/types/typeguards";
import { getErrorMessage } from "@/utils/getErrorMessage";

/**
 * Keeps the fields `getErrorMessage` drops. Bun's transport failures carry a
 * `code` (e.g. `ConnectionClosed`) that tells a dropped socket from a timeout.
 */
export function describeFetchError(cause: unknown): Record<string, string> {
  const described: Record<string, string> = {
    error: getErrorMessage(cause),
  };
  if (cause instanceof Error) {
    described.name = cause.name;
  }
  if (isRecord(cause) && isString(cause.code)) {
    described.code = cause.code;
  }
  return described;
}
