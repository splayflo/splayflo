import { useStore } from "@nanostores/react";
import * as React from "react";
import { useCanvasDoc } from "@/canvasDoc/useCanvasDoc";
import { START_NEW_HISTORY_FAILED_MESSAGE } from "@/editor/components/UnreadableHistoryPanel/constants";
import { recordLocalNoteEdit } from "@/naming/watchAutoNameInputs";
import { useOptionalCanvasLease } from "@/storage/CanvasLeaseContext";
import { CanvasLeaseReleasedError } from "@/storage/errors";
import { createMemoryHistories } from "@/storage/memory/createMemoryHistories";
import { useLeaseSettled } from "@/storage/useLeaseSettled";
import {
  $flowTextEditorHistories,
  flowTextEditorHistoryFor,
} from "@/stores/flowTextEditorHistories";
import { appendTextEditorHistoryVersion } from "@/textEditorHistory/appendTextEditorHistoryVersion";
import { createEmptyTextEditorHistory } from "@/textEditorHistory/createEmptyTextEditorHistory";
import { deleteTextEditorHistoryVersion } from "@/textEditorHistory/deleteTextEditorHistoryVersion";
import { findMostRecentImportedVersion } from "@/textEditorHistory/findMostRecentImportedVersion";
import { selectedTextEditorHistoryVersion } from "@/textEditorHistory/selectedTextEditorHistoryVersion";
import { selectTextEditorHistoryVersion } from "@/textEditorHistory/selectTextEditorHistoryVersion";
import { textEditorHistoryKey } from "@/textEditorHistory/textEditorHistoryKey";
import type {
  FlowTextEditorHistoryRecord,
  FlowTextEditorVersion,
  TextImportCandidate,
} from "@/textEditorHistory/types";

type UseTextEditorHistoryArgs = {
  canvasId: string;
  nodeId: string;
  initialValue: string;
  project: (markdown: string) => void;
  notify: (message: string) => void;
};

type UseTextEditorHistoryResult = {
  history: FlowTextEditorHistoryRecord | null;
  selectedVersion: FlowTextEditorVersion | null;
  isHydrated: boolean;
  isPending: boolean;
  /** Why the stored history could not be read; actions wait while it is set (D12). */
  unreadableReason: string | null;
  /** Deletes the unreadable history and opens an empty one; the UI confirms first. */
  startNewHistory: () => Promise<void>;
  appendManual: (markdown: string) => Promise<boolean>;
  /** Appends the text of an opened file, labelled with the file name. */
  appendFile: (markdown: string, fileName: string) => Promise<boolean>;
  appendImport: (
    candidate: TextImportCandidate,
    sourceNodeId: string,
    sourceHandle: string
  ) => Promise<boolean>;
  selectVersion: (versionId: string) => Promise<void>;
  deleteVersion: (versionId: string) => Promise<void>;
};

export function useTextEditorHistory({
  canvasId,
  nodeId,
  initialValue,
  project,
  notify,
}: UseTextEditorHistoryArgs): UseTextEditorHistoryResult {
  const allHistories = useStore($flowTextEditorHistories);
  const history = allHistories[textEditorHistoryKey(canvasId, nodeId)] ?? null;
  const [isHydrated, setIsHydrated] = React.useState(false);
  // Actions still writing. Each waits behind the one before (D4).
  const [actionsInFlight, setActionsInFlight] = React.useState(0);
  const [unreadableReason, setUnreadableReason] = React.useState<string | null>(
    null
  );
  // Bumped by "Start a new history" to hydrate again.
  const [hydrateRound, setHydrateRound] = React.useState(0);
  const lease = useOptionalCanvasLease();
  const canvasDoc = useCanvasDoc();
  const settled = useLeaseSettled();
  // Outside an editor the history lives in memory, as before the seam.
  const histories = React.useMemo(
    () => lease?.histories ?? createMemoryHistories(canvasId),
    [canvasId, lease]
  );

  // `notify`/`project` are caller-supplied and may be fresh arrow functions
  // on every render. Reading them via refs keeps the hydration effect's
  // dependency array limited to values that only change when hydration
  // actually needs to rerun, avoiding an infinite hydrate -> setState ->
  // re-render -> new callback identity -> re-hydrate loop.
  const notifyRef = React.useRef(notify);
  notifyRef.current = notify;
  const projectRef = React.useRef(project);
  projectRef.current = project;
  // The node's text, which seeds an empty history. Every select, delete and
  // save projects new text into the node, so as a dependency it hydrated
  // again after each of them, and `isHydrated` dropped meanwhile.
  const initialValueRef = React.useRef(initialValue);
  initialValueRef.current = initialValue;

  React.useEffect(() => {
    // Hydrate once the lease has answered, so the owner check below is
    // settled and a normal open reads once.
    if (!settled) {
      return;
    }
    let active = true;
    const initialValue = initialValueRef.current;
    setIsHydrated(false);
    const open = async (): Promise<string | null> => {
      // Storage publishes what it read, or an empty record; nothing for a
      // record it cannot read.
      const read = await histories.hydrate("textEditor", nodeId);
      if (read.kind === "unreadable") {
        return read.reason;
      }
      // A node with text and no versions gets its text as the first
      // version. Only the owner writes it (or memory, outside an editor); a
      // reader becomes owner only by reloading, which seeds then. A lease
      // that seeds elsewhere (`repairsAtOpen` false) is not seeded here.
      const mayWrite =
        lease === null ||
        (lease.status.get() === "owner" && lease.repairsAtOpen);
      if (initialValue.trim().length > 0 && mayWrite) {
        try {
          await histories.update("textEditor", nodeId, (current) => {
            const base =
              current ??
              createEmptyTextEditorHistory(canvasId, nodeId, Date.now());
            // A used counter with no remaining versions is an intentional deletion.
            if (base.versions.length > 0 || base.nextVersionNumber > 1) {
              return current;
            }
            return appendTextEditorHistoryVersion(base, {
              id: crypto.randomUUID(),
              markdown: initialValue,
              createdAt: Date.now(),
              parentVersionId: null,
              origin: { type: "manual" },
              updatedAt: Date.now(),
            }).record;
          });
        } catch {
          notifyRef.current("Could not save the initial text editor version.");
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
        const record = flowTextEditorHistoryFor(canvasId, nodeId);
        const selected =
          record === null ? null : selectedTextEditorHistoryVersion(record);
        projectRef.current(selected ? selected.markdown : initialValue);
        setIsHydrated(true);
      })
      .catch((error: unknown) => {
        // A released lease's refusal (the synced kind reads only a history
        // copy still open) is the editor closing: nothing to say or project.
        if (!active || error instanceof CanvasLeaseReleasedError) {
          return;
        }
        // Nothing is published; later writes change what storage holds.
        setUnreadableReason(null);
        projectRef.current(initialValue);
        setIsHydrated(true);
        notifyRef.current("Could not load text editor history.");
      });
    return () => {
      active = false;
    };
  }, [canvasId, histories, hydrateRound, lease, nodeId, settled]);

  const runTransaction = React.useCallback(
    async (
      derive: (
        current: FlowTextEditorHistoryRecord
      ) => FlowTextEditorHistoryRecord,
      failureMessage: string,
      /** What to project when the next record selects nothing. A delete that
       *  empties the record passes "", because `initialValue` still holds the
       *  text of the version that was just deleted. */
      emptyValue: string = initialValue
    ) => {
      // Nothing writes a history that could not be read (D12); the node's
      // panel says so.
      if (unreadableReason !== null) {
        return null;
      }
      // Set inside the change when it changed the record.
      const outcome = { changed: false };
      setActionsInFlight((count) => count + 1);
      try {
        const next = await histories.update("textEditor", nodeId, (current) => {
          const base =
            current ??
            createEmptyTextEditorHistory(canvasId, nodeId, Date.now());
          const derived = derive(base);
          if (derived === base) {
            return current;
          }
          outcome.changed = true;
          return derived;
        });
        if (outcome.changed && next !== null) {
          const selected = selectedTextEditorHistoryVersion(next);
          if (
            selected?.origin.type === "manual" ||
            selected?.origin.type === "file"
          ) {
            recordLocalNoteEdit(
              canvasDoc.$doc.get(),
              nodeId,
              selected.markdown
            );
          }
          project(selected ? selected.markdown : emptyValue);
          return next;
        }
        return null;
      } catch {
        notify(failureMessage);
        return null;
      } finally {
        setActionsInFlight((count) => count - 1);
      }
    },
    [
      canvasId,
      canvasDoc,
      histories,
      initialValue,
      nodeId,
      notify,
      project,
      unreadableReason,
    ]
  );

  const startNewHistory = React.useCallback(async () => {
    try {
      await histories.replaceUnreadable("textEditor", nodeId);
      setHydrateRound((round) => round + 1);
    } catch {
      notifyRef.current(START_NEW_HISTORY_FAILED_MESSAGE);
    }
  }, [histories, nodeId]);

  const appendManual = React.useCallback(
    async (markdown: string) => {
      const id = crypto.randomUUID();
      const next = await runTransaction((current) => {
        if (markdown.trim().length === 0) {
          return current;
        }
        const selected = selectedTextEditorHistoryVersion(current);
        return appendTextEditorHistoryVersion(current, {
          id,
          markdown,
          createdAt: Date.now(),
          parentVersionId: selected ? selected.id : null,
          origin: { type: "manual" },
          updatedAt: Date.now(),
        }).record;
      }, "Could not save the text editor version.");
      return (
        next?.versions.some(
          (version) => version.id === id && version.markdown === markdown
        ) ?? false
      );
    },
    [runTransaction]
  );

  const appendFile = React.useCallback(
    async (markdown: string, fileName: string) => {
      const next = await runTransaction((current) => {
        if (markdown.trim().length === 0) {
          return current;
        }
        const selected = selectedTextEditorHistoryVersion(current);
        return appendTextEditorHistoryVersion(current, {
          id: crypto.randomUUID(),
          markdown,
          createdAt: Date.now(),
          parentVersionId: selected ? selected.id : null,
          origin: { type: "file", fileName },
          updatedAt: Date.now(),
        }).record;
      }, "Could not save the opened file as a version.");
      return next !== null;
    },
    [runTransaction]
  );

  const appendImport = React.useCallback(
    async (
      candidate: TextImportCandidate,
      sourceNodeId: string,
      sourceHandle: string
    ) => {
      const next = await runTransaction((current) => {
        const mostRecentImport = findMostRecentImportedVersion(
          current,
          sourceNodeId,
          sourceHandle
        );
        if (
          mostRecentImport &&
          mostRecentImport.origin.type === "import" &&
          mostRecentImport.origin.sourceRevisionKey === candidate.revisionKey
        ) {
          return current;
        }
        const selected = selectedTextEditorHistoryVersion(current);
        return appendTextEditorHistoryVersion(current, {
          id: crypto.randomUUID(),
          markdown: candidate.markdown,
          createdAt: Date.now(),
          parentVersionId: selected ? selected.id : null,
          origin: {
            type: "import",
            sourceNodeId,
            sourceHandle,
            sourceRevisionKey: candidate.revisionKey,
            sourceLabel: candidate.sourceLabel,
          },
          updatedAt: Date.now(),
        }).record;
      }, "Could not save the imported text version.");
      return next !== null;
    },
    [runTransaction]
  );

  const selectVersion = React.useCallback(
    async (versionId: string) => {
      await runTransaction(
        (current) =>
          selectTextEditorHistoryVersion(current, versionId, Date.now()),
        "Could not save the selected text editor version."
      );
    },
    [runTransaction]
  );

  const deleteVersion = React.useCallback(
    async (versionId: string) => {
      await runTransaction(
        (current) =>
          deleteTextEditorHistoryVersion(current, versionId, Date.now()),
        "Could not delete the version.",
        ""
      );
    },
    [runTransaction]
  );

  return {
    history,
    selectedVersion: history ? selectedTextEditorHistoryVersion(history) : null,
    isHydrated,
    isPending: actionsInFlight > 0,
    unreadableReason,
    startNewHistory,
    appendManual,
    appendFile,
    appendImport,
    selectVersion,
    deleteVersion,
  };
}
