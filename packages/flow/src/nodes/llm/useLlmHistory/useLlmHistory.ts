import * as React from "react";
import type { MediaRef } from "@/assets/types";
import { deepValueEqual } from "@/canvasHistory/deepValueEqual";
import { START_NEW_HISTORY_FAILED_MESSAGE } from "@/editor/components/UnreadableHistoryPanel/constants";
import { appendLlmHistoryVersion } from "@/llmHistory/appendLlmHistoryVersion";
import { compactLlmHistoryVersions } from "@/llmHistory/compactLlmHistoryVersions";
import { completionForLlmHistoryVersion } from "@/llmHistory/completionForLlmHistoryVersion";
import { createEmptyLlmHistory } from "@/llmHistory/createEmptyLlmHistory";
import { deleteLlmHistoryVersion } from "@/llmHistory/deleteLlmHistoryVersion";
import { effectiveLlmVersionMedia } from "@/llmHistory/effectiveLlmVersionMedia";
import { llmHistoryKey } from "@/llmHistory/llmHistoryKey";
import {
  type LlmHistoryProjection,
  llmHistoryProjection,
} from "@/llmHistory/llmHistoryProjection";
import { selectedLlmHistoryVersion } from "@/llmHistory/selectedLlmHistoryVersion";
import { selectLlmHistoryVersion } from "@/llmHistory/selectLlmHistoryVersion";
import type {
  FlowLlmHistoryRecord,
  FlowLlmHistoryVersion,
  GenerationMeta,
} from "@/llmHistory/types";
import { dropMismatchedLlmHistoryVersions } from "@/nodes/llm/dropMismatchedLlmHistoryVersions";
import type { LlmModality } from "@/nodes/llm/types";
import { useOptionalCanvasLease } from "@/storage/CanvasLeaseContext";
import { CanvasLeaseReleasedError } from "@/storage/errors";
import { createMemoryHistories } from "@/storage/memory/createMemoryHistories";
import { useLeaseSettled } from "@/storage/useLeaseSettled";
import {
  clearLlmCompletion,
  type FlowLlmCompletion,
  publishLlmCompletion,
} from "@/stores/flowLlmCompletions";
import {
  $flowLlmHistories,
  flowLlmHistoryFor,
} from "@/stores/flowLlmHistories";
import { useStoreSlice } from "@/utils/useStoreSlice/useStoreSlice";

type UseLlmHistoryArgs = {
  canvasId: string;
  nodeId: string;
  /** The node's modality: versions it cannot hold are dropped at open. */
  modality: LlmModality;
  audioTakeChoices?: unknown;
  notify: (message: string) => void;
  onProjectMedia?: (media: MediaRef | null) => void;
  onProjectVersion?: (version: FlowLlmHistoryVersion | null) => void;
};

type SelectionOutcome =
  | { ok: true }
  | {
      ok: false;
      error: string;
    };
type HistoryWriteOutcome = SelectionOutcome;

type UseLlmHistoryResult = {
  history: FlowLlmHistoryRecord | null;
  selectedVersion: ReturnType<typeof selectedLlmHistoryVersion>;
  isHydrated: boolean;
  /** Why the stored history could not be read; Run waits while it is set (D12). */
  unreadableReason: string | null;
  /** Deletes the unreadable history and opens an empty one; the UI confirms first. */
  startNewHistory: () => Promise<void>;
  isSelecting: boolean;
  appendCompletion: (
    completion: FlowLlmCompletion,
    options: {
      select?: boolean;
      id?: string;
      batchId?: string;
      launchIndex?: number;
      gen: GenerationMeta;
    }
  ) => Promise<void>;
  appendMediaVersion: (
    media: MediaRef,
    options: {
      select?: boolean;
      id?: string;
      batchId?: string;
      launchIndex?: number;
      gen: GenerationMeta;
      startedAt: number;
      finishedAt: number;
      timeZone?: string;
    }
  ) => Promise<HistoryWriteOutcome>;
  selectNewestVersion: (batchId?: string) => Promise<SelectionOutcome>;
  restoreSelectedVersion: () => void;
  selectVersion: (versionId: string) => Promise<void>;
  deleteVersion: (versionId: string) => Promise<void>;
};

/**
 * A node's LLM history. Every action is one change, applied by storage to
 * the stored record in that record's queue, so concurrent appends and a
 * second click both land (D4). Storage publishes each record once it is
 * stored; this hook projects the selection after that, never before (D5).
 */
export function useLlmHistory({
  canvasId,
  nodeId,
  modality,
  audioTakeChoices,
  notify,
  onProjectMedia,
  onProjectVersion,
}: UseLlmHistoryArgs): UseLlmHistoryResult {
  // One key, not the whole record: another node appending a version must not
  // re-render this one.
  const history = useStoreSlice(
    $flowLlmHistories,
    (all) => all[llmHistoryKey(canvasId, nodeId)] ?? null
  );
  const [isHydrated, setIsHydrated] = React.useState(false);
  const [unreadableReason, setUnreadableReason] = React.useState<string | null>(
    null
  );
  // Bumped by "Start a new history" to hydrate again.
  const [hydrateRound, setHydrateRound] = React.useState(0);
  // Selects and deletes still writing. Each waits behind the one before.
  const [selectionsInFlight, setSelectionsInFlight] = React.useState(0);
  const lease = useOptionalCanvasLease();
  const settled = useLeaseSettled();
  // Outside an editor (Storybook, a node test without a lease) the history
  // lives in memory only, as before the storage seam.
  const histories = React.useMemo(
    () => lease?.histories ?? createMemoryHistories(canvasId),
    [canvasId, lease]
  );

  const onProjectMediaRef = React.useRef(onProjectMedia);
  onProjectMediaRef.current = onProjectMedia;
  const onProjectVersionRef = React.useRef(onProjectVersion);
  onProjectVersionRef.current = onProjectVersion;
  const choicesRef = React.useRef(audioTakeChoices);
  choicesRef.current = audioTakeChoices;

  const project = React.useCallback(
    (record: FlowLlmHistoryRecord) => {
      const selected = selectedLlmHistoryVersion(record);
      onProjectVersionRef.current?.(selected);
      const media = effectiveLlmVersionMedia(selected, choicesRef.current);
      if (media) {
        onProjectMediaRef.current?.(media);
        clearLlmCompletion(nodeId);
      } else if (selected) {
        publishLlmCompletion(completionForLlmHistoryVersion(nodeId, selected));
        onProjectMediaRef.current?.(null);
      } else {
        clearLlmCompletion(nodeId);
        onProjectMediaRef.current?.(null);
      }
    },
    [nodeId]
  );

  // A viewer node can switch this history's selection (see the gallery's "Use
  // this version"). Projection is node-local — it patches this node's own data
  // — so the write lands in the store and this effect turns it into a
  // projection. Another device can renumber the selected version, renaming its
  // file, with the selection unchanged (sync spec §9), so the selected
  // version's number and media count too. The ref stops our own actions, and
  // a republish that changed none of them, from projecting again.
  const projectedRef = React.useRef<LlmHistoryProjection>({
    selectedVersionId: null,
    number: null,
    media: null,
  });
  React.useEffect(() => {
    if (!(history && isHydrated)) {
      return;
    }
    const next = llmHistoryProjection(history, audioTakeChoices);
    if (deepValueEqual(next, projectedRef.current)) {
      return;
    }
    projectedRef.current = next;
    project(history);
  }, [history, isHydrated, audioTakeChoices, project]);

  /** Projects a record this hook just stored. */
  const projectStored = React.useCallback(
    (record: FlowLlmHistoryRecord) => {
      projectedRef.current = llmHistoryProjection(record, choicesRef.current);
      project(record);
    },
    [project]
  );

  React.useEffect(() => {
    // Hydrate once the lease has answered: a normal open then reads once,
    // and the status below is settled when the repair asks for it.
    if (!settled) {
      return;
    }
    let active = true;
    setIsHydrated(false);
    const open = async (): Promise<string | null> => {
      // Storage publishes what it read, or an empty record; nothing for a
      // record it cannot read.
      const read = await histories.hydrate("llm", nodeId);
      if (read.kind === "unreadable") {
        return read.reason;
      }
      // Only the owner writes the repair: blank versions dropped, and the
      // versions this modality cannot hold (a legacy node held every kind).
      // A reader shows the record as stored; it becomes owner only by
      // reloading, which repairs again. A repair that fails is tried again
      // at the next open. A lease that repairs elsewhere
      // (`repairsAtOpen` false) is not repaired here at all.
      if (
        read.kind === "present" &&
        lease?.status.get() === "owner" &&
        lease.repairsAtOpen
      ) {
        try {
          await histories.update("llm", nodeId, (current) => {
            if (current === null) {
              return null;
            }
            const now = Date.now();
            return compactLlmHistoryVersions(
              dropMismatchedLlmHistoryVersions(current, modality, now),
              now
            );
          });
        } catch {
          notify("Could not repair saved LLM history.");
        }
      }
      return null;
    };
    open()
      .then((reason) => {
        if (!active) {
          return;
        }
        setUnreadableReason(reason);
        if (reason !== null) {
          return;
        }
        const record = flowLlmHistoryFor(canvasId, nodeId);
        if (record !== null) {
          project(record);
        }
        setIsHydrated(true);
      })
      .catch((error: unknown) => {
        // A released lease's refusal (the synced kind reads only a history
        // copy still open) is the editor closing: nothing to say or show.
        if (!active || error instanceof CanvasLeaseReleasedError) {
          return;
        }
        // Nothing is published: an empty copy on screen would look like a
        // lost history. Every later write is a change to what storage holds.
        setUnreadableReason(null);
        setIsHydrated(true);
        notify("Could not load LLM history.");
      });
    return () => {
      active = false;
    };
  }, [
    canvasId,
    histories,
    hydrateRound,
    lease,
    modality,
    nodeId,
    notify,
    project,
    settled,
  ]);

  const startNewHistory = React.useCallback(async () => {
    try {
      await histories.replaceUnreadable("llm", nodeId);
      setHydrateRound((round) => round + 1);
    } catch {
      notify(START_NEW_HISTORY_FAILED_MESSAGE);
    }
  }, [histories, nodeId, notify]);

  const appendCompletion = React.useCallback(
    async (
      completion: FlowLlmCompletion,
      options: {
        select?: boolean;
        id?: string;
        batchId?: string;
        launchIndex?: number;
        gen: GenerationMeta;
      }
    ) => {
      const select = options.select !== false;
      if (completion.error !== null || completion.finishedAt === null) {
        return;
      }
      if (completion.text.trim().length === 0) {
        const current = flowLlmHistoryFor(canvasId, nodeId);
        if (select && current !== null) {
          project(current);
        }
        return;
      }
      const id = options.id ?? crypto.randomUUID();
      const finishedAt = completion.finishedAt;
      const updatedAt = Date.now();
      try {
        const next = await histories.update(
          "llm",
          nodeId,
          (current) =>
            appendLlmHistoryVersion(
              current ?? createEmptyLlmHistory(canvasId, nodeId, updatedAt),
              {
                id,
                text: completion.text,
                startedAt: completion.startedAt,
                finishedAt,
                updatedAt,
                ...(options.batchId === undefined
                  ? {}
                  : { batchId: options.batchId }),
                ...(options.launchIndex === undefined
                  ? {}
                  : { launchIndex: options.launchIndex }),
                gen: options.gen,
              },
              { select }
            ).record
        );
        if (select && next !== null) {
          projectStored(next);
        }
      } catch {
        notify("Output generated, but LLM history could not be saved.");
      }
    },
    [canvasId, histories, nodeId, notify, project, projectStored]
  );

  // Reads the store rather than the render closure: within one batched run,
  // this callback is captured once but the history advances per iteration, so
  // a closure read would restore past the versions the batch just appended.
  const restoreSelectedVersion = React.useCallback(() => {
    const currentHistory = flowLlmHistoryFor(canvasId, nodeId);
    if (currentHistory) {
      project(currentHistory);
    } else {
      clearLlmCompletion(nodeId);
    }
  }, [canvasId, nodeId, project]);

  const appendMediaVersion = React.useCallback(
    async (
      media: MediaRef,
      options: {
        select?: boolean;
        id?: string;
        batchId?: string;
        launchIndex?: number;
        gen: GenerationMeta;
        startedAt: number;
        finishedAt: number;
        timeZone?: string;
      }
    ): Promise<HistoryWriteOutcome> => {
      const select = options.select !== false;
      const id = options.id ?? crypto.randomUUID();
      const updatedAt = Date.now();
      try {
        const next = await histories.update(
          "llm",
          nodeId,
          (current) =>
            appendLlmHistoryVersion(
              current ?? createEmptyLlmHistory(canvasId, nodeId, updatedAt),
              {
                id,
                text: "",
                startedAt: options.startedAt,
                finishedAt: options.finishedAt,
                updatedAt,
                media,
                ...(options.batchId === undefined
                  ? {}
                  : { batchId: options.batchId }),
                ...(options.launchIndex === undefined
                  ? {}
                  : { launchIndex: options.launchIndex }),
                gen: options.gen,
              },
              { select, timeZone: options.timeZone }
            ).record
        );
        if (select && next !== null) {
          projectStored(next);
        }
        return { ok: true };
      } catch {
        notify("Output generated, but LLM history could not be saved.");
        return {
          ok: false,
          error: "Output generated, but LLM history could not be saved.",
        };
      }
    },
    [canvasId, histories, nodeId, notify, projectStored]
  );

  const selectNewestVersion = React.useCallback(
    async (batchId?: string): Promise<SelectionOutcome> => {
      // Set inside the change when there is nothing to select.
      const refusal: { error: string | null } = { error: null };
      try {
        const next = await histories.update("llm", nodeId, (current) => {
          const candidates =
            current === null
              ? []
              : batchId === undefined
                ? current.versions
                : current.versions.filter(
                    (version) => version.batchId === batchId
                  );
          let newest = candidates[0];
          for (const version of candidates) {
            if (batchId === undefined) {
              if (!newest || version.number > newest.number) {
                newest = version;
              }
              continue;
            }
            const newestLaunchIndex = newest?.launchIndex ?? -1;
            const versionLaunchIndex = version.launchIndex ?? -1;
            if (
              !newest ||
              versionLaunchIndex > newestLaunchIndex ||
              (versionLaunchIndex === newestLaunchIndex &&
                version.number > newest.number)
            ) {
              newest = version;
            }
          }
          if (current === null || newest === undefined) {
            refusal.error =
              batchId === undefined
                ? "No history version is available"
                : "No history version is available for this video batch";
            return null;
          }
          return selectLlmHistoryVersion(current, newest.id, Date.now());
        });
        if (refusal.error !== null) {
          return { ok: false, error: refusal.error };
        }
        if (next !== null) {
          projectStored(next);
        }
        return { ok: true };
      } catch {
        notify("Selection could not be saved.");
        return { ok: false, error: "Selection could not be saved." };
      }
    },
    [histories, nodeId, notify, projectStored]
  );

  const selectVersion = React.useCallback(
    async (versionId: string) => {
      setSelectionsInFlight((count) => count + 1);
      try {
        const next = await histories.update("llm", nodeId, (current) =>
          current === null
            ? null
            : selectLlmHistoryVersion(current, versionId, Date.now())
        );
        if (next !== null) {
          projectStored(next);
        }
      } catch {
        notify("Could not save the selected LLM version.");
      } finally {
        setSelectionsInFlight((count) => count - 1);
      }
    },
    [histories, nodeId, notify, projectStored]
  );

  const deleteVersion = React.useCallback(
    async (versionId: string) => {
      setSelectionsInFlight((count) => count + 1);
      try {
        const next = await histories.update("llm", nodeId, (current) =>
          current === null
            ? null
            : deleteLlmHistoryVersion(current, versionId, Date.now())
        );
        if (next !== null) {
          projectStored(next);
        }
      } catch {
        notify("Could not delete the version.");
      } finally {
        setSelectionsInFlight((count) => count - 1);
      }
    },
    [histories, nodeId, notify, projectStored]
  );

  return {
    history,
    selectedVersion: history ? selectedLlmHistoryVersion(history) : null,
    isHydrated,
    unreadableReason,
    startNewHistory,
    isSelecting: selectionsInFlight > 0,
    appendCompletion,
    appendMediaVersion,
    restoreSelectedVersion,
    selectNewestVersion,
    selectVersion,
    deleteVersion,
  };
}
