import * as Y from "yjs";

/** Some client's clock in `a` is above its clock in `b` (absent: 0). Throws when a vector does not decode. */
export function stateVectorExceeds(a: Uint8Array, b: Uint8Array): boolean {
  const clocksOfB = Y.decodeStateVector(b);
  for (const [client, clock] of Y.decodeStateVector(a)) {
    if (clock > (clocksOfB.get(client) ?? 0)) {
      return true;
    }
  }
  return false;
}
