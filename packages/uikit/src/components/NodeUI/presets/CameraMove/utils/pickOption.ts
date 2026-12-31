/** `value` when it is one of `options`, typed as that option; otherwise `undefined`. */
export function pickOption<T extends string>(
  options: readonly T[],
  value: unknown
): T | undefined {
  return typeof value === "string"
    ? options.find((option) => option === value)
    : undefined;
}
