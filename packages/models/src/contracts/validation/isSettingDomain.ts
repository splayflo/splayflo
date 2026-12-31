import type { SettingDomain } from "@splayflo/models/contracts/types";
import { isClosedRecord } from "./isClosedRecord";
import { isStringSet } from "./isStringSet";
import { settingValueInDomain } from "./settingValueInDomain";
export function isSettingDomain(value: unknown): value is SettingDomain {
  if (
    !(
      isClosedRecord(value, [
        "type",
        "minimum",
        "maximum",
        "minimumScope",
        "maximumScope",
        "maximumLength",
        "values",
        "default",
        "allowedOrigins",
      ]) &&
      (value.type === "integer" ||
        value.type === "number" ||
        value.type === "string" ||
        value.type === "boolean")
    )
  ) {
    return false;
  }
  for (const [bound, scope] of [
    [value.minimum, value.minimumScope],
    [value.maximum, value.maximumScope],
  ]) {
    if (
      bound === undefined
        ? scope !== undefined
        : typeof bound !== "number" ||
          !Number.isFinite(bound) ||
          !(
            scope === "provider" ||
            scope === "host" ||
            scope === "application"
          ) ||
          !(value.type === "integer" || value.type === "number") ||
          (value.type === "integer" && !Number.isSafeInteger(bound))
    ) {
      return false;
    }
  }
  if (
    typeof value.minimum === "number" &&
    typeof value.maximum === "number" &&
    value.minimum > value.maximum
  ) {
    return false;
  }
  if (
    value.maximumLength !== undefined &&
    (value.type !== "string" ||
      typeof value.maximumLength !== "number" ||
      !Number.isSafeInteger(value.maximumLength) ||
      value.maximumLength < 1)
  ) {
    return false;
  }
  const domain: Pick<
    SettingDomain,
    "type" | "minimum" | "maximum" | "maximumLength"
  > = {
    type: value.type,
    ...(typeof value.maximumLength === "number"
      ? { maximumLength: value.maximumLength }
      : {}),
    ...(typeof value.minimum === "number" ? { minimum: value.minimum } : {}),
    ...(typeof value.maximum === "number" ? { maximum: value.maximum } : {}),
  };
  if (
    value.values !== undefined &&
    (!Array.isArray(value.values) ||
      value.values.length === 0 ||
      new Set(value.values).size !== value.values.length ||
      !value.values.every((item: unknown) =>
        settingValueInDomain(item, domain)
      ))
  ) {
    return false;
  }
  if (
    !isStringSet(value.allowedOrigins) ||
    value.allowedOrigins.length === 0 ||
    !value.allowedOrigins.every((origin) =>
      ["explicit", "operation-default", "generated"].includes(origin)
    )
  ) {
    return false;
  }
  if (!isClosedRecord(value.default, ["kind", "value"])) {
    return false;
  }
  if (value.default.kind === "provider-default") {
    return !(
      Object.hasOwn(value.default, "value") ||
      value.allowedOrigins.includes("operation-default")
    );
  }
  return (
    value.default.kind === "value" &&
    settingValueInDomain(value.default.value, domain) &&
    (value.values === undefined ||
      (Array.isArray(value.values) &&
        value.values.includes(value.default.value)))
  );
}
