import {
  nativeAgentPromptMarkdown,
  nativePromptSnapshotMarkdown,
  type PromptRecoveryScope,
  type PromptRecoveryStorage,
  type PromptRecoveryTarget,
  type StoredPromptRecovery,
} from "@splayflo/flow";
import { sharedCanvasRevision } from "@splayflo/sync";
import type { AgentOutcome } from "@/agentAccess/types";
import { comparePromptChanges } from "./comparePromptChanges";
import type {
  CurrentSharedPrompt,
  PromptRecoveryChoice,
} from "./promptRecoveryTypes";

function key({ node, field }: PromptRecoveryTarget): string {
  return JSON.stringify([
    node.id,
    node.incarnation.client,
    node.incarnation.clock,
    field,
  ]);
}

function needsRecovery(
  record: StoredPromptRecovery,
  current: CurrentSharedPrompt
): boolean {
  const draftShape = sharedCanvasRevision(record.draft);
  if (
    current.currentRevision === record.draftRevision ||
    !current.canRecover ||
    sharedCanvasRevision(current.snapshot) === draftShape ||
    sharedCanvasRevision(record.original) === draftShape ||
    current.changes.some(
      ({ beforeRevision }) => beforeRevision === record.draftRevision
    )
  ) {
    return false;
  }
  const base = nativePromptSnapshotMarkdown(record.original);
  const own = nativePromptSnapshotMarkdown(record.draft);
  const merged = nativePromptSnapshotMarkdown(current.snapshot);
  let candidateRevision = record.baseRevision;
  let candidate = base;
  let matched = false;
  // Follow the agent's causal revisions, including an inverse of a recent edit.
  for (const change of [...current.changes].reverse()) {
    if (
      change.beforeRevision === candidateRevision ||
      (!matched && nativeAgentPromptMarkdown(change.before) === base)
    ) {
      candidate = nativeAgentPromptMarkdown(change.after);
      candidateRevision = change.afterRevision;
      matched = true;
    }
  }
  return (
    base === own ||
    comparePromptChanges(base, own, candidate, merged) === "conflict"
  );
}

type RecoveryPorts = {
  scope: PromptRecoveryScope;
  storage: PromptRecoveryStorage;
  ready: () => Promise<boolean>;
  flush: () => Promise<boolean>;
  read: (
    target: PromptRecoveryTarget,
    signal: AbortSignal
  ) => Promise<AgentOutcome<CurrentSharedPrompt>>;
  resolve: (
    choice: PromptRecoveryChoice,
    signal: AbortSignal
  ) => Promise<AgentOutcome<{ currentRevision: string }>>;
  changed: (records: readonly StoredPromptRecovery[]) => void;
  allocateId?: () => string;
};

export function createMusePromptRecovery({
  scope,
  storage,
  ready,
  flush,
  read,
  resolve,
  changed,
  allocateId = () => crypto.randomUUID(),
}: RecoveryPorts) {
  const life = new AbortController();
  const records = new Map<string, StoredPromptRecovery>();
  let active: Promise<void> | null = null;
  let again = false;

  function publish(): void {
    if (!life.signal.aborted) {
      changed(
        [...records.values()].filter((item) => item.conflict !== undefined)
      );
    }
  }

  async function forget(record: StoredPromptRecovery) {
    if (
      (await storage.remove(scope, record.id)) &&
      records.get(key(record))?.id === record.id
    ) {
      records.delete(key(record));
      publish();
    }
  }

  async function observe(
    record: StoredPromptRecovery,
    current: CurrentSharedPrompt
  ) {
    if (records.get(key(record))?.id !== record.id) {
      return;
    }
    if (record.conflict === undefined && !needsRecovery(record, current)) {
      await forget(record);
      return;
    }
    if (record.conflict?.currentRevision === current.currentRevision) {
      return;
    }
    // A restore changes the prompt's sharing incarnation. Preserve the local
    // draft, but do not offer its old selection as a current server write.
    if (
      record.conflict !== undefined &&
      record.conflict.sharingRevision !== current.sharingRevision
    ) {
      return;
    }
    const next = {
      ...record,
      conflict: {
        sharingRevision: current.sharingRevision,
        currentRevision: current.currentRevision,
        merged: current.snapshot,
      },
    };
    if (
      (await storage.put(scope, next, record.id)) &&
      records.get(key(record))?.id === record.id
    ) {
      records.set(key(record), next);
      publish();
    }
  }

  async function replay(record: StoredPromptRecovery) {
    const { decision } = record;
    if (decision === undefined) {
      return;
    }
    const request = { ...decision, node: record.node, field: record.field };
    const outcome = await resolve(
      decision.choice === "draft"
        ? { ...request, choice: "draft", draft: record.draft }
        : { ...request, choice: "merged" },
      life.signal
    );
    if (outcome.kind === "ok") {
      await forget(record);
    } else if (
      outcome.kind === "refused" &&
      outcome.code === "prompt_changed"
    ) {
      const { decision: _decision, ...next } = record;
      if (
        (await storage.put(scope, next, record.id)) &&
        records.get(key(record))?.id === record.id
      ) {
        records.set(key(record), next);
        publish();
        const latest = await read(next, life.signal);
        if (latest.kind === "ok") {
          await observe(next, latest.value);
        }
      }
    }
  }

  async function settle() {
    if (!(await ready()) || life.signal.aborted) {
      return;
    }
    const snapshot = await storage.list(scope);
    if (snapshot === null || life.signal.aborted) {
      return;
    }
    records.clear();
    for (const record of snapshot) {
      records.set(key(record), record);
    }
    publish();
    if (snapshot.length === 0) {
      return;
    }
    if (!(await flush()) || life.signal.aborted) {
      return;
    }
    for (const record of snapshot) {
      if (life.signal.aborted || records.get(key(record))?.id !== record.id) {
        continue;
      }
      if (record.decision !== undefined) {
        await replay(record);
      } else {
        const response = await read(record, life.signal);
        if (response.kind === "ok" && !life.signal.aborted) {
          await observe(record, response.value);
        }
      }
    }
  }

  function schedule(): void {
    if (life.signal.aborted) {
      return;
    }
    if (active !== null) {
      again = true;
      return;
    }
    active = settle()
      .catch(() => undefined)
      .finally(() => {
        active = null;
        if (again) {
          again = false;
          schedule();
        }
      });
  }

  return {
    schedule,
    close() {
      life.abort();
    },
    async choose(
      record: StoredPromptRecovery,
      choice: "draft" | "merged"
    ): Promise<boolean> {
      const current = records.get(key(record));
      if (
        life.signal.aborted ||
        current?.id !== record.id ||
        current?.conflict === undefined ||
        record.conflict === undefined ||
        current.conflict.currentRevision !== record.conflict.currentRevision ||
        current.decision !== undefined
      ) {
        return false;
      }
      const next = {
        ...current,
        decision: {
          requestId: allocateId(),
          choice,
          expectedRevision: record.conflict.currentRevision,
          sharingRevision: record.conflict.sharingRevision,
        },
      };
      if (!(await storage.put(scope, next, current.id))) {
        return false;
      }
      records.set(key(record), next);
      publish();
      schedule();
      return true;
    },
  };
}
