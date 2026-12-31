/** Only validated, acyclic JSON declarations reach this boundary. */
export function deepFreezeContract<T>(value: T): Readonly<T> {
  if (typeof value === "object" && value !== null) {
    for (const child of Object.values(value)) {
      deepFreezeContract(child);
    }
    Object.freeze(value);
  }
  return value;
}
