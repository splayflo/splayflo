/** A copy of `element` with `field` set; existing keys keep their place. */
export function withField<T extends object>(
  element: T,
  field: string,
  value: unknown
): T {
  return { ...element, [field]: value };
}
