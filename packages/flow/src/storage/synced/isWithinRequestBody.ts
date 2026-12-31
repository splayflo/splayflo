import { type ExchangeMessage, encodeExchangeRequest } from "@splayflo/sync";
import { MAX_REQUEST_BODY_BYTES } from "@splayflo/wire";

/**
 * Whether the body of a request carrying this message alone is within the
 * size the server's gate takes (`MAX_REQUEST_BODY_BYTES`), or within
 * `maxBodyBytes` when given. A marked message that is not is never sent
 * marked: its document is demoted at once (versions spec §2, row 19).
 */
export function isWithinRequestBody(
  message: ExchangeMessage,
  maxBodyBytes: number = MAX_REQUEST_BODY_BYTES
): boolean {
  return encodeExchangeRequest([message]).length <= maxBodyBytes;
}
