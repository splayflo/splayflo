import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useFlowStorage } from "@/storage/FlowStorageContext";
import type {
  ReplaceComparison,
  ReplaceComparisonAssets,
} from "./comparisonTypes";

type LoadedPair = Omit<ReplaceComparisonAssets, "onPairReady"> & {
  identity: string;
  sequence: number;
};

/**
 * Pass null while comparison is hidden (Edit or ordinary Viewer mode).
 * Forward onPairReady to ImageComparison: previous URLs stay held until its decoded pair commits.
 */
export function useReplaceComparisonAssets(
  descriptor: ReplaceComparison | null
): ReplaceComparisonAssets {
  const { get } = useFlowStorage().media;
  const [loaded, setLoaded] = useState<LoadedPair | null>(null);
  const held = useRef(new Map<number, Set<string>>());
  const sequence = useRef(0);
  const identity = JSON.stringify(descriptor);
  const currentIdentity = useRef(identity);
  useLayoutEffect(() => {
    currentIdentity.current = identity;
  }, [identity]);
  // Histories can project equivalent refs as new objects. Only semantic changes reacquire.
  const [request, setRequest] = useState({ identity, descriptor });
  if (request.identity !== identity) {
    setRequest({ identity, descriptor });
  }

  useEffect(() => {
    const comparison = request.descriptor;
    if (!comparison) {
      for (const urls of held.current.values()) {
        for (const url of urls) {
          URL.revokeObjectURL(url);
        }
      }
      held.current.clear();
      setLoaded(null);
      return;
    }
    let canceled = false;
    const ids = [
      ...new Set(
        [comparison.before?.assetId, comparison.after.assetId].filter(
          (id) => id !== undefined
        )
      ),
    ];
    Promise.all(
      ids.map(async (id) => {
        try {
          return { id, blob: await get(id) };
        } catch {
          return { id, blob: undefined };
        }
      })
    ).then((assets) => {
      if (canceled) {
        return;
      }
      const urls = new Map<string, string>();
      for (const { id, blob } of assets) {
        if (blob) {
          urls.set(id, URL.createObjectURL(blob));
        }
      }
      const allocation = ++sequence.current;
      held.current.set(allocation, new Set(urls.values()));
      const beforeSrc = comparison.before
        ? urls.get(comparison.before.assetId)
        : undefined;
      const afterSrc = urls.get(comparison.after.assetId);
      setLoaded({
        sequence: allocation,
        identity: request.identity,
        comparison,
        before: beforeSrc
          ? { status: "available", src: beforeSrc }
          : { status: "missing" },
        after: afterSrc
          ? { status: "available", src: afterSrc }
          : { status: "missing" },
        pending: false,
      });
    });
    return () => {
      canceled = true;
    };
  }, [request, get]);

  const onPairReady = useCallback(
    (key: string) => {
      if (
        !loaded ||
        loaded.comparison?.key !== key ||
        loaded.identity !== currentIdentity.current
      ) {
        return;
      }
      // A stale callback must never release a newer, not-yet-committed allocation.
      for (const [allocation, urls] of held.current) {
        if (allocation < loaded.sequence) {
          for (const url of urls) {
            URL.revokeObjectURL(url);
          }
          held.current.delete(allocation);
        }
      }
    },
    [loaded]
  );

  // Includes allocations created before React could commit their setLoaded update.
  useEffect(() => {
    const allocations = held.current;
    return () => {
      for (const urls of allocations.values()) {
        for (const url of urls) {
          URL.revokeObjectURL(url);
        }
      }
      allocations.clear();
    };
  }, []);

  if (!descriptor) {
    return {
      comparison: null,
      before: { status: "missing" },
      after: { status: "missing" },
      pending: false,
      onPairReady,
    };
  }
  if (loaded) {
    return {
      comparison: loaded.comparison,
      before: loaded.before,
      after: loaded.after,
      pending: loaded.identity !== identity,
      onPairReady,
    };
  }
  return {
    comparison: descriptor,
    before: { status: descriptor.before ? "pending" : "missing" },
    after: { status: "pending" },
    pending: true,
    onPairReady,
  };
}
