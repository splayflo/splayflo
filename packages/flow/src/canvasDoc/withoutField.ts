/** A copy of `element` without `field`. */
export function withoutField<T extends object>(element: T, field: string): T {
  const copy = { ...element };
  Reflect.deleteProperty(copy, field);
  return copy;
}
