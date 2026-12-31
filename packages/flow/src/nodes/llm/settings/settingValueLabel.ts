/** How a contract setting's value reads on its control. */
export function settingValueLabel(
  key: string,
  value: string | number | boolean
): string {
  if (key === "framesBetween" && typeof value === "number") {
    return `×${value + 1}`;
  }
  if (
    (key === "background" || key === "promptExpansionMode") &&
    typeof value === "string"
  ) {
    return value.charAt(0).toUpperCase() + value.slice(1);
  }
  return String(value);
}
