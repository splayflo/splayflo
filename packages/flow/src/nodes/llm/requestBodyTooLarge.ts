import { MULTIPART_FRAMING_BYTES } from "./constants";
import { requestBodySize } from "./requestBodySize";

/**
 * True when a submit's JSON fields and its files would not fit under
 * `maxBytes`: the operation's own request cap for a contract run, Bun's limit
 * otherwise. Such a run is refused before anything is saved or sent.
 */
export function requestBodyTooLarge(
  fields: unknown,
  fileSizes: readonly number[],
  maxBytes: number
): boolean {
  return (
    requestBodySize(fields, fileSizes) > maxBytes - MULTIPART_FRAMING_BYTES
  );
}
