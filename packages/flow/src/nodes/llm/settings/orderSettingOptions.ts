import { STRING_SETTING_DISPLAY_ORDER } from "./constants";

/**
 * A string-list setting's values in the order a person reads them: the values
 * STRING_SETTING_DISPLAY_ORDER knows in its order, then any other value in the
 * order it arrived.
 */
export function orderSettingOptions(options: readonly string[]): string[] {
  const known = STRING_SETTING_DISPLAY_ORDER.filter((value) =>
    options.includes(value)
  );
  const unknown = options.filter(
    (value) => !STRING_SETTING_DISPLAY_ORDER.includes(value)
  );
  return [...known, ...unknown];
}
