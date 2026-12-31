/** Same keys, and every value identical by reference. */
export function shallowEqualRecords<TValue>(
  a: Readonly<Record<string, TValue>>,
  b: Readonly<Record<string, TValue>>
): boolean {
  const aKeys = Object.keys(a);
  if (aKeys.length !== Object.keys(b).length) {
    return false;
  }
  for (const key of aKeys) {
    if (!Object.is(a[key], b[key])) {
      return false;
    }
  }
  return true;
}
