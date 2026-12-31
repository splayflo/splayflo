import type { CanvasMutation } from "@splayflo/sync";
import * as Y from "@splayflo/sync/document";
import { isRecord } from "@/types/typeguards";
import type { AgentHandoff } from "../types";
import { AgentGraphEditError } from "./AgentGraphEditError";
import {
  historyRevision,
  identityOf,
  nodesOf,
  readAgentWires,
  revisionOf,
  wiresOf,
  yRevision,
} from "./graphState";

type Area = "nodes" | "edges";
type Field = { scope: "element" | "data"; key: string };
type Change = {
  area: Area;
  id: string;
  before: string | null;
  fields: Field[] | null;
};
type Dependency = { id: string; socket: string | null };
export type SelectionInverse = {
  version: 2;
  changes: Change[];
  neighbors: string[];
  inputs: Dependency[];
  removing: AgentHandoff[];
  revision: string;
};
const areas = ["nodes", "edges"] as const;
function maps(doc: Y.Doc, area: Area) {
  return area === "nodes" ? nodesOf(doc) : wiresOf(doc);
}
function cloneValue(value: unknown) {
  return value instanceof Y.AbstractType
    ? value.clone()
    : structuredClone(value);
}
function pack(map: Y.Map<unknown>, fields: Field[] | null) {
  const copy = new Y.Doc();
  try {
    const saved = fields ? new Y.Map<unknown>() : map.clone();
    copy.getMap("prior").set("element", saved);
    if (fields) {
      const data = new Y.Map<unknown>();
      if (fields.some((field) => field.scope === "data")) {
        saved.set("data", data);
      }
      for (const field of fields) {
        const source = field.scope === "element" ? map : map.get("data");
        const dest = field.scope === "element" ? saved : data;
        if (source instanceof Y.Map && source.has(field.key)) {
          dest.set(field.key, cloneValue(source.get(field.key)));
        }
      }
    }
    return Buffer.from(Y.encodeStateAsUpdate(copy)).toString("base64");
  } finally {
    copy.destroy();
  }
}
function fieldState(map: Y.Map<unknown>, key: string) {
  const item = map._map.get(key);
  return [
    item ? [item.id.client, item.id.clock, item.deleted] : null,
    yRevision(map.get(key)) ?? null,
  ];
}
function changed(a: Y.Map<unknown>, b: Y.Map<unknown>) {
  const fields: Field[] = [];
  function compare(
    left: Y.Map<unknown>,
    right: Y.Map<unknown>,
    scope: Field["scope"]
  ) {
    for (const key of new Set([...left.keys(), ...right.keys()])) {
      const old = left.get(key),
        next = right.get(key);
      if (
        scope === "element" &&
        key === "data" &&
        old instanceof Y.Map &&
        next instanceof Y.Map
      ) {
        compare(old, next, "data");
        continue;
      }
      if (
        revisionOf(fieldState(left, key)) !== revisionOf(fieldState(right, key))
      ) {
        fields.push({ key, scope });
      }
    }
  }
  compare(a, b, "element");
  return fields;
}
function state(
  doc: Y.Doc,
  tx: CanvasMutation,
  plan: Omit<SelectionInverse, "revision">
) {
  const wires = readAgentWires(doc),
    nodes = nodesOf(doc);
  return revisionOf([
    plan.changes.map((c) => {
      const m = maps(doc, c.area).get(c.id);
      // Node removal also depends on every member of its frame, all incident
      // wires, and each form of retained History, including Chat.
      if (c.area === "nodes" && c.fields === null) {
        return [
          c.id,
          yRevision(m),
          wires.filter((w) => w.source === c.id || w.target === c.id),
          [...nodes]
            .filter(([, n]) => n.get("parentId") === c.id)
            .map(([id, n]) => identityOf(id, n))
            .sort((a, b) => (a?.id ?? "").localeCompare(b?.id ?? "")),
          (["text", "llm", "chat"] as const).map((kind) =>
            historyRevision(tx.readHistory(kind, c.id))
          ),
        ];
      }
      if (c.fields && m) {
        return [
          identityOf(c.id, m),
          c.fields.map((f) => {
            const target = f.scope === "element" ? m : m.get("data");
            return target instanceof Y.Map ? fieldState(target, f.key) : null;
          }),
        ];
      }
      return [c.id, yRevision(m)];
    }),
    plan.neighbors.map((id) => identityOf(id, nodes.get(id))),
    plan.inputs.map((i) =>
      wires.filter((w) => w.target === i.id && w.targetHandle === i.socket)
    ),
  ]);
}
export function captureSelectionInverse(doc: Y.Doc) {
  const before = new Y.Doc();
  Y.applyUpdate(before, Y.encodeStateAsUpdate(doc));
  return {
    close: () => before.destroy(),
    finish(tx: CanvasMutation): SelectionInverse | null {
      const changes: Change[] = [],
        neighbors = new Set<string>(),
        inputs = new Map<string, Dependency>(),
        removing: AgentHandoff[] = [];
      for (const area of areas) {
        const previous = maps(before, area),
          now = maps(doc, area);
        for (const id of new Set([...previous.keys(), ...now.keys()])) {
          const old = previous.get(id),
            next = now.get(id);
          const fields = old && next ? changed(old, next) : null;
          if (fields?.length === 0) {
            continue;
          }
          changes.push({
            area,
            id,
            before: old ? pack(old, fields) : null,
            fields,
          });
          if (area === "nodes" && !old) {
            const identity = identityOf(id, next);
            if (identity) {
              removing.push({ nodeId: id, incarnation: identity.incarnation });
            }
          }
          for (const map of [old, next]) {
            const parent = map?.get("parentId");
            if (typeof parent === "string") {
              neighbors.add(parent);
            }
            if (area !== "edges" || !map) {
              continue;
            }
            const source = map.get("source"),
              target = map.get("target"),
              handle = map.get("targetHandle");
            if (typeof source === "string") {
              neighbors.add(source);
            }
            if (typeof target === "string") {
              neighbors.add(target);
              const socket = typeof handle === "string" ? handle : null;
              inputs.set(JSON.stringify([target, socket]), {
                id: target,
                socket,
              });
            }
          }
        }
      }
      if (!changes.length) {
        return null;
      }
      const inverse = {
        version: 2 as const,
        changes,
        neighbors: [...neighbors],
        inputs: [...inputs.values()],
        removing,
      };
      return { ...inverse, revision: state(doc, tx, inverse) };
    },
  };
}
export function isSelectionInverse(v: unknown): v is SelectionInverse {
  return (
    isRecord(v) &&
    v.version === 2 &&
    typeof v.revision === "string" &&
    Array.isArray(v.neighbors) &&
    v.neighbors.every((id) => typeof id === "string") &&
    Array.isArray(v.inputs) &&
    v.inputs.every(
      (i) =>
        isRecord(i) &&
        typeof i.id === "string" &&
        (i.socket === null || typeof i.socket === "string")
    ) &&
    Array.isArray(v.removing) &&
    v.removing.every(
      (n) =>
        isRecord(n) &&
        typeof n.nodeId === "string" &&
        isRecord(n.incarnation) &&
        typeof n.incarnation.client === "number" &&
        typeof n.incarnation.clock === "number"
    ) &&
    Array.isArray(v.changes) &&
    v.changes.every(
      (c) =>
        isRecord(c) &&
        (c.area === "nodes" || c.area === "edges") &&
        typeof c.id === "string" &&
        (c.before === null || typeof c.before === "string") &&
        (c.fields === null ||
          (Array.isArray(c.fields) &&
            c.fields.every(
              (f) =>
                isRecord(f) &&
                (f.scope === "element" || f.scope === "data") &&
                typeof f.key === "string"
            )))
    )
  );
}
export function undoSelection(
  doc: Y.Doc,
  tx: CanvasMutation,
  inverse: SelectionInverse
) {
  if (state(doc, tx, inverse) !== inverse.revision) {
    throw new AgentGraphEditError(
      "conflict",
      null,
      "The selection or a dependent wire, frame, or History has changed."
    );
  }
  // Validate before writing. The enclosing SQLite transaction owns all writes.
  for (const c of inverse.changes) {
    const dest = maps(doc, c.area);
    if (c.before === null) {
      dest.delete(c.id);
      continue;
    }
    const prior = new Y.Doc();
    try {
      Y.applyUpdate(prior, Buffer.from(c.before, "base64"));
      const saved = prior.getMap("prior").get("element");
      if (!(saved instanceof Y.Map)) {
        throw new Error("Unreadable selection Undo");
      }
      if (c.fields === null) {
        dest.set(c.id, saved.clone());
        continue;
      }
      const current = dest.get(c.id);
      if (!current) {
        throw new Error("Missing Undo target");
      }
      for (const f of c.fields) {
        const from = f.scope === "element" ? saved : saved.get("data"),
          to = f.scope === "element" ? current : current.get("data");
        if (!(from instanceof Y.Map && to instanceof Y.Map)) {
          throw new Error("Missing Undo field");
        }
        if (from.has(f.key)) {
          to.set(f.key, cloneValue(from.get(f.key)));
        } else {
          to.delete(f.key);
        }
      }
    } finally {
      prior.destroy();
    }
  }
}
