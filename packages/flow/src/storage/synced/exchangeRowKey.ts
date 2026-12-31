import { EXCHANGE_ROW_PREFIX } from "./constants";

/** The key of what an exchange brought: `x:<uuid>`. */
export function exchangeRowKey(uuid: string): string {
  return `${EXCHANGE_ROW_PREFIX}${uuid}`;
}
