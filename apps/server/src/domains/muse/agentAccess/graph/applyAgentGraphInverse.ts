import * as Y from "@splayflo/sync/document";
import { AgentGraphEditError } from "./AgentGraphEditError";
import { agentPromptField } from "./agentCatalog";
import {
  readAgentPromptMarkdown,
  writeAgentPromptMarkdown,
} from "./agentPromptCodec";
import { writeAgentWireFields } from "./agentWireFields";
import {
  dataOf,
  identityOf,
  inputRevision,
  nodesOf,
  readAgentWires,
  revisionOf,
  sameIdentity,
  wiresOf,
  yRevision,
} from "./graphState";
import { promptRevision } from "./inspectAgentGraph";
import { UnsupportedPromptError } from "./promptTree";
import type {
  AgentGraphIdentity,
  AgentGraphInverse,
  AgentPromptChange,
  AgentWire,
} from "./types";

type ApplyInverseArgs = {
  doc: Y.Doc;
  inverse: AgentGraphInverse;
  checkNode(target: AgentGraphInverse["nodes"][number]): boolean;
};

function undoConflict(nodeId: string): never {
  throw new AgentGraphEditError(
    "conflict",
    null,
    "This card has changed. Review it in Muse before undoing the batch.",
    { nodeId }
  );
}

function undo({ doc, inverse, checkNode }: ApplyInverseArgs): {
  removedWires: AgentWire[];
  restoredWires: AgentWire[];
  affectedNodeIds: string[];
  promptChanges: AgentPromptChange[];
} {
  const edges = readAgentWires(doc);
  const nodes = nodesOf(doc);
  const wires = wiresOf(doc);
  const removing = new Set(inverse.added.map(({ wire }) => wire.id));
  const affected = new Set<string>();
  const checkIdentity = (identity: AgentGraphIdentity): Y.Map<unknown> => {
    const node = nodes.get(identity.id);
    const current = identityOf(identity.id, node);
    if (
      current === null ||
      !(node instanceof Y.Map) ||
      !sameIdentity(identity, current)
    ) {
      return undoConflict(identity.id);
    }
    return node;
  };
  for (const field of inverse.fields ?? []) {
    if (revisionOf(yRevision(checkIdentity(field.node))) !== field.revision) {
      undoConflict(field.node.id);
    }
    affected.add(field.node.id);
  }
  for (const target of inverse.nodes) {
    const { id } = target.node;
    const node = checkIdentity(target.node);
    const current = revisionOf([
      yRevision(node),
      edges.filter((wire) => wire.source === id || wire.target === id),
    ]);
    if (target.revision !== current || !checkNode(target)) {
      undoConflict(id);
    }
    affected.add(id);
  }
  for (const { wire, inputRevision: expected } of inverse.added) {
    const current = edges.find((edge) => sameIdentity(edge, wire));
    if (
      current?.revision !== wire.revision ||
      inputRevision(edges, wire.target, wire.targetHandle ?? "") !== expected
    ) {
      undoConflict(wire.target);
    }
    affected.add(wire.source);
    affected.add(wire.target);
  }
  for (const {
    wire,
    source,
    target,
    inputRevision: expected,
  } of inverse.removed) {
    checkIdentity(source);
    checkIdentity(target);
    if (
      (!removing.has(wire.id) && wires.has(wire.id)) ||
      inputRevision(edges, wire.target, wire.targetHandle ?? "") !== expected
    ) {
      undoConflict(wire.target);
    }
    affected.add(wire.source);
    affected.add(wire.target);
  }
  const prompts = inverse.prompts.map((prompt) => {
    const node = checkIdentity(prompt.node);
    const { key, handle } = agentPromptField(node.get("type"), prompt.field);
    const fragment = dataOf(node)?.get(key);
    if (
      !(fragment instanceof Y.XmlFragment) ||
      promptRevision(fragment) !== prompt.revision ||
      inputRevision(edges, prompt.node.id, handle) !== prompt.inputRevision
    ) {
      return undoConflict(prompt.node.id);
    }
    affected.add(prompt.node.id);
    return { fragment, ...prompt };
  });
  for (const field of inverse.fields ?? []) {
    const map = checkIdentity(field.node);
    const holder = field.scope === "node" ? map : dataOf(map);
    if (!holder) {
      undoConflict(field.node.id);
    }
    if (field.absent) {
      holder.delete(field.key);
    } else {
      holder.set(field.key, structuredClone(field.previous));
    }
  }
  const promptChanges: AgentPromptChange[] = [];
  for (const { fragment, markdown, node, field, revision } of prompts) {
    try {
      const before = readAgentPromptMarkdown(fragment);
      writeAgentPromptMarkdown(fragment, markdown);
      promptChanges.push({
        node,
        field,
        beforeRevision: revision,
        afterRevision: promptRevision(fragment),
        before,
        after: readAgentPromptMarkdown(fragment),
      });
    } catch (error) {
      if (error instanceof UnsupportedPromptError) {
        undoConflict(node.id);
      }
      throw error;
    }
  }
  for (const { wire } of inverse.added) {
    wires.delete(wire.id);
  }
  const restoring = new Set<string>();
  for (const { wire, fields } of inverse.removed) {
    writeAgentWireFields(doc, wire.id, fields);
    restoring.add(wire.id);
  }
  for (const { node } of inverse.nodes) {
    nodes.delete(node.id);
  }
  return {
    removedWires: inverse.added.map(({ wire }) => wire),
    restoredWires: readAgentWires(doc).filter(({ id }) => restoring.has(id)),
    affectedNodeIds: [...affected],
    promptChanges,
  };
}

/** Undo uses the same detached validation boundary as a forward edit. */
export function applyAgentGraphInverse(args: ApplyInverseArgs) {
  const doc = new Y.Doc({ gc: args.doc.gc });
  try {
    Y.applyUpdate(doc, Y.encodeStateAsUpdate(args.doc));
    const baseVector = Y.encodeStateVector(args.doc);
    const result = doc.transact(() => undo({ ...args, doc }));
    Y.applyUpdate(args.doc, Y.encodeStateAsUpdate(doc, baseVector));
    return result;
  } finally {
    doc.destroy();
  }
}
