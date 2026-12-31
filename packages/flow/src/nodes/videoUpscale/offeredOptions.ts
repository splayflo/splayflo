import type { SettingDomain } from "@splayflo/models/contracts/types";

/** The label table's keys the domain offers, in the table's (fal's) order. */
export function offeredOptions(
  labels: Readonly<Record<string, string>>,
  domain: SettingDomain | undefined
): string[] {
  return Object.keys(labels).filter(
    (key) => domain?.values?.some((value) => String(value) === key) === true
  );
}
