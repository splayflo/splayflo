import { REMOTE_ORIGIN } from "@splayflo/sync";
import type { Node } from "@xyflow/react";
import type * as Y from "yjs";
import { DATA_KEY, EDGES_MAP, NODES_MAP } from "@/canvasDoc/canvasDocLayout";
import { getNodeKind } from "@/utils/getNodeKind";

// A Note's value is projected from History, outside the canvas document.
// Only the writer of a manual or file version reports an authored edit.
const noteEdits = new WeakMap<Y.Doc, Map<string, string>>();

export function recordLocalNoteEdit(
  doc: Y.Doc | null,
  id: string,
  markdown: string
): void {
  if (doc) {
    noteEdits.get(doc)?.set(id, markdown);
  }
}

/**
 * React Flow projects the same patch for a local and a received prompt. Read
 * the origin before that queue drains. Invalidate downstream work as well,
 * including an empty Note whose selected version can arrive after its wire.
 */
export function watchAutoNameInputs(
  doc: Y.Doc,
  changed: (id: string, local: boolean) => void
) {
  const nodes = doc.getMap(NODES_MAP);
  const edges = doc.getMap<Y.Map<unknown>>(EDGES_MAP);
  const targets = new Map<string, string>();
  for (const [id, wire] of edges) {
    const target = wire.get("target");
    if (typeof target === "string") {
      targets.set(id, target);
    }
  }

  function notify(ids: Set<string>, local: boolean) {
    if (!ids.size) {
      return;
    }
    const outputs = new Map<string, string[]>();
    for (const wire of edges.values()) {
      const source = wire.get("source");
      const target = wire.get("target");
      if (typeof source === "string" && typeof target === "string") {
        const next = outputs.get(source) ?? [];
        next.push(target);
        outputs.set(source, next);
      }
    }
    // Set iteration includes additions and visits a cycle only once.
    for (const id of ids) {
      changed(id, local);
      for (const target of outputs.get(id) ?? []) {
        ids.add(target);
      }
    }
  }

  const onNodes = (
    events: Y.YEvent<Y.AbstractType<unknown>>[],
    transaction: Y.Transaction
  ) => {
    const local = transaction.local && transaction.origin !== REMOTE_ORIGIN;
    const ids = new Set<string>();
    for (const event of events) {
      const [id, location, field] = event.path;
      if (id === undefined) {
        for (const key of event.changes.keys.keys()) {
          // A replacement under an old id never inherits a pending request.
          authored.delete(key);
          projected.delete(key);
          if (local) {
            changed(key, false);
          } else {
            ids.add(key);
          }
        }
      } else if (typeof id === "string" && location === DATA_KEY) {
        const keys =
          typeof field === "string" ? [field] : event.changes.keys.keys();
        for (const key of keys) {
          if (
            key === "systemPrompt" ||
            key === "userPrompt" ||
            key === "media" ||
            !(
              local ||
              ["name", "nameCleared", "nameClaim", "importClaim"].includes(key)
            )
          ) {
            ids.add(id);
          }
        }
      } else if (
        typeof id === "string" &&
        !local &&
        event.changes.keys.has(DATA_KEY)
      ) {
        ids.add(id);
      }
    }
    notify(ids, local);
  };
  const onEdges = (
    events: Y.YEvent<Y.AbstractType<unknown>>[],
    transaction: Y.Transaction
  ) => {
    const ids = new Set<string>();
    for (const event of events) {
      const [id] = event.path;
      for (const key of typeof id === "string"
        ? [id]
        : event.changes.keys.keys()) {
        const old = targets.get(key);
        if (old) {
          ids.add(old);
          targets.delete(key);
        }
        const target = edges.get(key)?.get("target");
        if (typeof target === "string") {
          ids.add(target);
          targets.set(key, target);
        }
      }
    }
    notify(ids, transaction.local && transaction.origin !== REMOTE_ORIGIN);
  };
  const authored = new Map<string, string>();
  const projected = new Map<string, unknown>();
  noteEdits.set(doc, authored);
  nodes.observeDeep(onNodes);
  edges.observeDeep(onEdges);
  return {
    projectNotes(list: readonly Node[]) {
      // The separate History document can deliver a Note without a canvas
      // transaction. Only a matching local commit authorizes that projection.
      const local = new Set<string>();
      const received = new Set<string>();
      for (const node of list) {
        if (getNodeKind(node) !== "textEditor") {
          continue;
        }
        const {
          id,
          data: { value },
        } = node;
        if (projected.get(id) === value) {
          continue;
        }
        projected.set(id, value);
        if (typeof value === "string" && authored.get(id) === value) {
          local.add(id);
        } else {
          received.add(id);
        }
        authored.delete(id);
      }
      notify(local, true);
      notify(received, false);
    },
    stop() {
      noteEdits.delete(doc);
      nodes.unobserveDeep(onNodes);
      edges.unobserveDeep(onEdges);
    },
  };
}
