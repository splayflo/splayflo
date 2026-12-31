import {
  type FlowEditorControls,
  type FlowPromptRecoveryNotice,
  type StoredPromptRecovery,
  type SyncedFlowStorage,
  watchNativePromptDraftChanges,
} from "@splayflo/flow";
import { AnimatePresence } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { AgentOwnerApi } from "@/agentAccess/createAgentOwnerApi";
import { flushAgentCanvas } from "@/agentAccess/flushAgentCanvas";
import { SAVE_WAIT_MS } from "@/session/constants";
import { idleWithin } from "@/session/idleWithin";
import { createMusePromptRecovery } from "./createMusePromptRecovery";
import { PromptRecoveryNotice } from "./PromptRecoveryNotice";

const online = () => navigator.onLine;

export function useMusePromptRecovery({
  storage,
  canvasId,
  personId,
  storeId,
  ownerApi,
}: {
  storage: SyncedFlowStorage;
  canvasId: string;
  personId: string | null;
  storeId: string | null;
  ownerApi: AgentOwnerApi | null;
}) {
  const controller = useRef<ReturnType<typeof createMusePromptRecovery> | null>(
    null
  );
  const latest = useRef<FlowEditorControls | null>(null);
  const detach = useRef<(() => void) | null>(null);
  const [notices, setNotices] = useState<{
    canvasId: string;
    storeId: string;
    records: readonly StoredPromptRecovery[];
  } | null>(null);

  const connect = useCallback((controls: FlowEditorControls | null) => {
    latest.current = controls;
    detach.current?.();
    detach.current = null;
    const recovery = controller.current;
    if (recovery === null || controls === null) {
      return;
    }
    let stop: (() => void) | null = null;
    const unwatch = controls.watchDocument((doc) => {
      stop?.();
      stop =
        doc === null
          ? null
          : watchNativePromptDraftChanges(doc, recovery.schedule);
      if (doc !== null) {
        recovery.schedule();
      }
    });
    detach.current = () => {
      stop?.();
      unwatch();
    };
  }, []);

  useEffect(() => {
    if (
      ownerApi === null ||
      storage.promptRecovery === undefined ||
      personId === null ||
      storeId === null
    ) {
      return;
    }
    const recovery = createMusePromptRecovery({
      scope: { canvasId, personId, storeId },
      storage: storage.promptRecovery,
      ready: async () =>
        !(await idleWithin(() => storage.idle(), SAVE_WAIT_MS)).failed,
      flush: async () =>
        (await flushAgentCanvas(storage, canvasId, online)) === null,
      read: (target, signal) =>
        ownerApi.promptChanges(canvasId, target, signal),
      resolve: (choice, signal) =>
        ownerApi.resolvePrompt(canvasId, choice, signal),
      changed: (records) => setNotices({ canvasId, storeId, records }),
    });
    controller.current = recovery;
    connect(latest.current);
    const stop = storage.sync.$status.listen(recovery.schedule);
    const visible = () => {
      if (document.visibilityState === "visible") {
        recovery.schedule();
      }
    };
    window.addEventListener("online", recovery.schedule);
    document.addEventListener("visibilitychange", visible);
    recovery.schedule();
    return () => {
      stop();
      window.removeEventListener("online", recovery.schedule);
      document.removeEventListener("visibilitychange", visible);
      detach.current?.();
      detach.current = null;
      recovery.close();
      controller.current = null;
    };
  }, [canvasId, connect, ownerApi, personId, storage, storeId]);

  const notice: FlowPromptRecoveryNotice = (
    nodeId,
    field,
    incarnation,
    focusPrompt
  ) => {
    const record =
      notices?.canvasId === canvasId &&
      notices.storeId === storeId &&
      incarnation !== null
        ? notices.records.find(
            (entry) =>
              entry.node.id === nodeId &&
              entry.field === field &&
              entry.node.incarnation.client === incarnation.client &&
              entry.node.incarnation.clock === incarnation.clock
          )
        : undefined;
    return (
      <AnimatePresence initial={false}>
        {record === undefined ? null : (
          <PromptRecoveryNotice
            choose={(choice) =>
              controller.current?.choose(record, choice) ??
              Promise.resolve(false)
            }
            focusPrompt={focusPrompt}
            key={field}
            record={record}
            retry={() => controller.current?.schedule()}
          />
        )}
      </AnimatePresence>
    );
  };

  return { connect, notice };
}
