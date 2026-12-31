import type { ReadableAtom } from "nanostores";
import * as React from "react";

/**
 * Subscribes to a nanostore but re-renders only when the selected slice
 * changes under `isEqual`.
 *
 * The flow stores are whole-record atoms — one entry per node — so reading them
 * with `useStore` re-renders every subscriber whenever *any* node's entry
 * changes. During a streamed run that is once per token, across the whole
 * canvas. A consumer that only needs its own entry (or its wired sources')
 * selects it here and stays put while the rest of the record churns.
 */
export function useStoreSlice<TValue, TSlice>(
  store: ReadableAtom<TValue>,
  select: (value: TValue) => TSlice,
  isEqual: (a: TSlice, b: TSlice) => boolean = Object.is
): TSlice {
  // Read through refs: the selector usually closes over render-scope values
  // (a node id, a wired-source list) and would otherwise have to be memoized
  // at every call site.
  const selectRef = React.useRef(select);
  selectRef.current = select;
  const isEqualRef = React.useRef(isEqual);
  isEqualRef.current = isEqual;

  const cacheRef = React.useRef<{ slice: TSlice } | null>(null);

  const getSnapshot = React.useCallback(() => {
    const next = selectRef.current(store.get());
    const cached = cacheRef.current;
    // useSyncExternalStore compares snapshots by identity, so an equal-but-new
    // slice must return the cached instance or it re-renders forever.
    if (cached && isEqualRef.current(cached.slice, next)) {
      return cached.slice;
    }
    cacheRef.current = { slice: next };
    return next;
  }, [store]);

  const subscribe = React.useCallback(
    (onChange: () => void) => store.subscribe(onChange),
    [store]
  );

  return React.useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
