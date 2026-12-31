import { LOCAL_ROW_PREFIX, LOCAL_ROW_TIME_DIGITS } from "./constants";

/**
 * The key of an update made in this browser: `l:<time, base 36>-<uuid>`. The
 * time is the injected clock's, padded to a fixed width so that keys sort as
 * text in the order they were made.
 */
export function localRowKey(time: number, uuid: string): string {
  const whole = Math.floor(time);
  if (!(whole >= 0 && whole < 36 ** LOCAL_ROW_TIME_DIGITS)) {
    throw new RangeError(`A row's time is out of range: ${time}`);
  }
  const digits = whole.toString(36).padStart(LOCAL_ROW_TIME_DIGITS, "0");
  return `${LOCAL_ROW_PREFIX}${digits}-${uuid}`;
}
