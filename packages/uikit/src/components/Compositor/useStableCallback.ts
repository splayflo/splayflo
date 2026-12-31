import * as React from "react";

/**
 * A function whose identity never changes and which always calls the closure
 * of the latest render. For handlers passed to memoised children: they stay
 * equal between renders, so the children skip, and still see current state.
 */
export function useStableCallback<Args extends unknown[], Result>(
  callback: (...args: Args) => Result
): (...args: Args) => Result {
  const latest = React.useRef(callback);
  latest.current = callback;
  return React.useCallback((...args: Args) => latest.current(...args), []);
}
