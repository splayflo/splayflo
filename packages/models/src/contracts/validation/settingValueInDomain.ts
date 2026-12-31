import type { Scalar, SettingDomain } from "@splayflo/models/contracts/types";
export function settingValueInDomain(
  value: unknown,
  domain: Pick<
    SettingDomain,
    "type" | "minimum" | "maximum" | "maximumLength" | "values"
  >
): value is Scalar {
  const validType =
    domain.type === "integer"
      ? typeof value === "number" && Number.isSafeInteger(value)
      : domain.type === "number"
        ? typeof value === "number" && Number.isFinite(value)
        : typeof value === domain.type;
  return (
    validType &&
    (typeof value !== "number" ||
      ((domain.minimum === undefined || value >= domain.minimum) &&
        (domain.maximum === undefined || value <= domain.maximum))) &&
    (typeof value !== "string" ||
      domain.maximumLength === undefined ||
      Array.from(value).length <= domain.maximumLength) &&
    (domain.values === undefined ||
      domain.values.some((item) => item === value))
  );
}
