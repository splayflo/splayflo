import {
  CANVAS_NODES,
  captureNativePromptSnapshot,
  type NativePromptSnapshot,
  readNodeIncarnation,
  sharedCanvasPromptRevision,
} from "@splayflo/sync";
import { MUSE_TEXT_PROMPT_FIELDS } from "@splayflo/wire";
import * as Y from "yjs";
import type { PromptRecoveryTarget } from "./promptRecoveryTypes";

export type NativePromptDraft = PromptRecoveryTarget & {
  revision: string;
  snapshot: NativePromptSnapshot;
};
export type NativePromptDraftPair = {
  before: NativePromptDraft;
  after: NativePromptDraft;
};
export const NATIVE_PROMPT_DRAFTS = Symbol(
  "native prompt drafts in a Yjs transaction"
);

const fields = ["context", "user"] satisfies PromptRecoveryTarget["field"][];

function promptKey(
  nodeId: string,
  field: PromptRecoveryTarget["field"]
): string {
  return JSON.stringify([nodeId, field]);
}

/** A local transaction captures its exact rich draft before remote rows can merge it. */
export function watchNativePromptDrafts(
  doc: Y.Doc,
  listeners: {
    draft: (
      before: NativePromptDraft,
      after: NativePromptDraft,
      transaction: Y.Transaction
    ) => void;
    remote: () => void;
  }
): () => void {
  const nodes = doc.getMap(CANVAS_NODES);
  const known = new Map<string, NativePromptDraft>();
  function capture(
    nodeId: string,
    field: PromptRecoveryTarget["field"],
    transaction?: Y.Transaction
  ) {
    const key = promptKey(nodeId, field);
    const before = known.get(key);
    const node = nodes.get(nodeId);
    const incarnation = readNodeIncarnation(node);
    const data =
      node instanceof Y.Map && node.get("type") === "llmText"
        ? node.get("data")
        : null;
    const fragment =
      data instanceof Y.Map
        ? data.get(MUSE_TEXT_PROMPT_FIELDS[field].key)
        : null;
    if (incarnation === null || !(fragment instanceof Y.XmlFragment)) {
      known.delete(key);
      return false;
    }
    const revision = sharedCanvasPromptRevision(fragment);
    if (before?.revision === revision) {
      return false;
    }
    const snapshot = captureNativePromptSnapshot(fragment);
    if (snapshot === null) {
      known.delete(key);
      return false;
    }
    const after = {
      node: { id: nodeId, incarnation },
      field,
      revision,
      snapshot,
    };
    known.set(key, after);
    if (
      transaction?.local &&
      before !== undefined &&
      before.node.incarnation.client === incarnation.client &&
      before.node.incarnation.clock === incarnation.clock
    ) {
      listeners.draft(before, after, transaction);
    }
    return true;
  }
  for (const id of nodes.keys()) {
    for (const field of fields) {
      capture(id, field);
    }
  }

  const observe = (
    events: Y.YEvent<Y.AbstractType<unknown>>[],
    transaction: Y.Transaction
  ) => {
    const affected = new Map<string, Set<PromptRecoveryTarget["field"]>>();
    function mark(
      id: string,
      changes: readonly PromptRecoveryTarget["field"][]
    ) {
      const current = affected.get(id) ?? new Set();
      for (const field of changes) {
        current.add(field);
      }
      affected.set(id, current);
    }
    for (const event of events) {
      const [id, location, fieldKey] = event.path;
      if (id === undefined) {
        for (const changed of event.changes.keys.keys()) {
          mark(changed, fields);
        }
      } else if (typeof id === "string") {
        if (location === undefined) {
          if (
            event.changes.keys.has("data") ||
            event.changes.keys.has("type")
          ) {
            mark(id, fields);
          }
        } else if (location === "data") {
          mark(
            id,
            fields.filter((field) => {
              const { key } = MUSE_TEXT_PROMPT_FIELDS[field];
              return (
                fieldKey === key ||
                (fieldKey === undefined && event.changes.keys.has(key))
              );
            })
          );
        }
      }
    }
    let changed = false;
    for (const [id, targets] of affected) {
      for (const field of targets) {
        changed = capture(id, field, transaction) || changed;
      }
    }
    if (changed && !transaction.local) {
      listeners.remote();
    }
  };
  nodes.observeDeep(observe);
  return () => nodes.unobserveDeep(observe);
}

/** Reconciliation only needs a signal after local tracked typing or a remote update. */
export function watchNativePromptDraftChanges(
  doc: Y.Doc,
  notify: () => void
): () => void {
  function changed(
    _update: Uint8Array,
    _origin: unknown,
    _doc: Y.Doc,
    transaction: Y.Transaction
  ) {
    if (!transaction.local || transaction.meta.has(NATIVE_PROMPT_DRAFTS)) {
      notify();
    }
  }
  doc.on("update", changed);
  return () => doc.off("update", changed);
}
