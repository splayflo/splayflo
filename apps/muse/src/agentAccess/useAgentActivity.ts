import { useCallback, useEffect, useRef, useState } from "react";
import { museEventStream } from "@/events/museEventStream";
import type {
  AgentActivityCursor,
  AgentActivityEntry,
  AgentActivityPage,
  AgentOutcome,
} from "./types";
import { useOwnerCanvasList } from "./useOwnerCanvasList";

type ActivityRead = {
  observed: AgentActivityEntry[];
  notified: AgentActivityEntry[];
  display: AgentActivityPage;
  keepOlder: boolean;
};

function isOlder(entry: AgentActivityCursor, cursor: AgentActivityCursor) {
  return (
    entry.at < cursor.at ||
    (entry.at === cursor.at && entry.changeId < cursor.changeId)
  );
}

/** Maintain one ordered Activity window while catching up to the last observed head. */
export function useAgentActivity({
  canvasId,
  active,
  read,
  readEntry,
  storeId,
}: {
  canvasId: string;
  storeId: string | null;
  active: boolean;
  read: (
    signal: AbortSignal,
    before?: AgentActivityCursor
  ) => Promise<AgentOutcome<AgentActivityPage>>;
  readEntry: (
    changeId: string,
    signal: AbortSignal
  ) => Promise<AgentOutcome<AgentActivityEntry>>;
}) {
  const head = useRef<{ at: number; seen: Set<string> } | null>(null);
  const pending = useRef(new Set<string>());
  const announced = useRef(new Set<string>());
  const windowEnd = useRef<AgentActivityEntry | undefined>(undefined);
  const olderRequested = useRef<AgentActivityCursor | null>(null);
  const [page, setPage] = useState<AgentActivityPage | null>(null);
  const [announcements, setAnnouncements] = useState<AgentActivityEntry[]>([]);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const readWindow = useCallback(
    async (signal: AbortSignal): Promise<AgentOutcome<ActivityRead>> => {
      const requested = olderRequested.current;
      const previousHead = head.current;
      const through = windowEnd.current;
      const observed: AgentActivityEntry[] = [];
      let firstPage: AgentActivityPage | undefined;
      let nextCursor: AgentActivityCursor | null = null;
      try {
        do {
          const answer = await read(signal, nextCursor ?? undefined);
          if (answer.kind !== "ok") {
            return answer;
          }
          const before = nextCursor;
          if (
            signal.aborted ||
            (before !== null &&
              answer.value.entries.some((entry) => !isOlder(entry, before)))
          ) {
            return { kind: "ambiguous" };
          }
          firstPage ??= answer.value;
          for (const entry of answer.value.entries) {
            observed.push(entry);
          }
          nextCursor = answer.value.nextCursor;
          // Scan the full boundary millisecond. IDs can tie in time and a new
          // ID may sort below an entry observed in the previous snapshot.
        } while (
          nextCursor !== null &&
          (nextCursor.at >=
            (previousHead?.at ?? observed[0]?.at ?? Number.POSITIVE_INFINITY) ||
            (through !== undefined && isOlder(through, nextCursor)) ||
            (requested !== null && !isOlder(nextCursor, requested)))
        );
        const observedIds = new Set(observed.map(({ changeId }) => changeId));
        const notified: AgentActivityEntry[] = [];
        for (const id of [...pending.current]) {
          if (!(observedIds.has(id) || signal.aborted)) {
            const exact = await readEntry(id, signal);
            if (exact.kind === "ok") {
              notified.push(exact.value);
            }
          }
        }
        const keepOlder = requested !== null || through !== undefined;
        return {
          kind: "ok",
          value: {
            observed,
            notified,
            keepOlder,
            display: keepOlder ? { entries: observed, nextCursor } : firstPage,
          },
        };
      } finally {
        if (requested !== null && !signal.aborted) {
          olderRequested.current = null;
          setLoadingOlder(false);
        }
      }
    },
    [read, readEntry]
  );
  const onResult = useCallback((answer: AgentOutcome<ActivityRead>) => {
    if (answer.kind === "refused") {
      setPage(null);
      return;
    }
    if (answer.kind !== "ok") {
      return;
    }
    const { observed: entries, notified, display, keepOlder } = answer.value;
    const known = head.current;
    const arrived = [...entries, ...notified].filter(({ at, changeId }) => {
      const signaled = pending.current.delete(changeId);
      if (announced.current.has(changeId)) {
        return false;
      }
      if (
        signaled ||
        (known !== null &&
          (at > known.at || (at === known.at && !known.seen.has(changeId))))
      ) {
        announced.current.add(changeId);
        return true;
      }
      return false;
    });
    if (arrived.length > 0) {
      const listed = new Set(
        [...entries, ...notified].map(({ changeId }) => changeId)
      );
      arrived.sort((left, right) => (isOlder(left, right) ? -1 : 1));
      setAnnouncements((previous) => [
        ...previous.filter(({ changeId }) => listed.has(changeId)),
        ...arrived,
      ]);
    }
    const newest = entries[0]?.at ?? Number.NEGATIVE_INFINITY;
    // Keep an empty baseline too, so the first agent edit is announced.
    if (known === null || newest >= known.at) {
      head.current = {
        at: newest,
        seen: new Set(
          entries
            .filter(({ at }) => at === newest)
            .map(({ changeId }) => changeId)
        ),
      };
    }
    windowEnd.current = keepOlder ? entries.at(-1) : undefined;
    setPage(display);
  }, []);
  const { result, refresh } = useOwnerCanvasList({
    active,
    canvasId,
    onResult,
    read: readWindow,
  });
  useEffect(() => {
    if (!active || storeId === null) {
      return;
    }
    return museEventStream.listenAgentActivity((event) => {
      if (event.canvasId !== canvasId || event.storeId !== storeId) {
        return;
      }
      if (event.action === "edit") {
        if (
          announced.current.has(event.changeId) ||
          pending.current.has(event.changeId)
        ) {
          return;
        }
        pending.current.add(event.changeId);
      }
      refresh();
    });
  }, [active, canvasId, refresh, storeId]);
  const loadOlder = () => {
    if (page?.nextCursor == null || olderRequested.current !== null) {
      return;
    }
    olderRequested.current = page.nextCursor;
    setLoadingOlder(true);
    refresh();
  };
  return { announcements, loadOlder, loadingOlder, page, refresh, result };
}
