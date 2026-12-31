import { REFUSED_ROW_PREFIX } from "./constants";

/** The key of an update the server refused: `q:<uuid>`. */
export function refusedRowKey(uuid: string): string {
  return `${REFUSED_ROW_PREFIX}${uuid}`;
}
