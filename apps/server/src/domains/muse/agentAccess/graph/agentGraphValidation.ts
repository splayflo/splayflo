import { agentCard } from "./agentCatalog";
import { isAgentWireValue } from "./agentWireFields";
import { AGENT_GRAPH_LIMITS } from "./graphLimits";
import type {
  AgentGraphIdentity,
  AgentGraphInverse,
  AgentGraphOperation,
  AgentNodeRef,
  AgentWire,
} from "./types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= 2048;
}

function isOrdinal(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function isRevision(value: unknown): value is string {
  return typeof value === "string" && /^[\w-]{43}$/u.test(value);
}

function isField(value: unknown): value is "context" | "user" {
  return value === "context" || value === "user";
}

function isKind(value: unknown): value is string {
  return typeof value === "string" && agentCard(value) !== undefined;
}

function isIdentity(value: unknown): value is AgentGraphIdentity {
  return (
    isRecord(value) &&
    isId(value.id) &&
    isRecord(value.incarnation) &&
    isOrdinal(value.incarnation.client) &&
    isOrdinal(value.incarnation.clock)
  );
}

function isNodeRef(value: unknown): value is AgentNodeRef {
  return (
    isRecord(value) &&
    (Object.hasOwn(value, "name")
      ? typeof value.name === "string" &&
        value.id === undefined &&
        value.incarnation === undefined
      : isIdentity(value))
  );
}

function isWire(value: unknown): value is AgentWire {
  return (
    isRecord(value) &&
    isId(value.source) &&
    isId(value.target) &&
    (value.sourceHandle === null || isId(value.sourceHandle)) &&
    (value.targetHandle === null || isId(value.targetHandle)) &&
    isRevision(value.revision) &&
    isIdentity(value)
  );
}

function listOf<T>(
  value: unknown,
  guard: (element: unknown) => element is T,
  max: number = AGENT_GRAPH_LIMITS.operations
): value is T[] {
  return Array.isArray(value) && value.length <= max && value.every(guard);
}

type InverseNode = AgentGraphInverse["nodes"][number];
type InversePrompt = AgentGraphInverse["prompts"][number];
type InverseAdded = AgentGraphInverse["added"][number];
type InverseRemoved = AgentGraphInverse["removed"][number];

function isInverseNode(value: unknown): value is InverseNode {
  return (
    isRecord(value) &&
    isIdentity(value.node) &&
    isKind(value.kind) &&
    isRevision(value.revision) &&
    isRevision(value.historyRevision)
  );
}

function isInversePrompt(value: unknown): value is InversePrompt {
  return (
    isRecord(value) &&
    isIdentity(value.node) &&
    isField(value.field) &&
    typeof value.markdown === "string" &&
    value.markdown.length <= AGENT_GRAPH_LIMITS.markdownCharacters &&
    isRevision(value.revision) &&
    isRevision(value.inputRevision)
  );
}

function isInverseAdded(value: unknown): value is InverseAdded {
  return (
    isRecord(value) && isWire(value.wire) && isRevision(value.inputRevision)
  );
}

function isInverseRemoved(value: unknown): value is InverseRemoved {
  return (
    isRecord(value) &&
    isWire(value.wire) &&
    isRevision(value.inputRevision) &&
    isIdentity(value.source) &&
    isIdentity(value.target) &&
    value.source.id === value.wire.source &&
    value.target.id === value.wire.target &&
    isRecord(value.fields) &&
    isAgentWireValue(value.fields) &&
    value.fields.source === value.wire.source &&
    value.fields.target === value.wire.target &&
    value.fields.sourceHandle === value.wire.sourceHandle &&
    value.fields.targetHandle === value.wire.targetHandle
  );
}

export function isAgentGraphInverse(
  value: unknown
): value is AgentGraphInverse {
  return (
    isRecord(value) &&
    value.version === 1 &&
    (value.fields === undefined ||
      (Array.isArray(value.fields) &&
        value.fields.every(
          (f) =>
            isRecord(f) &&
            isIdentity(f.node) &&
            (f.scope === "node" || f.scope === "data") &&
            isId(f.key) &&
            typeof f.absent === "boolean" &&
            isRevision(f.revision) &&
            isAgentWireValue(f.previous)
        ))) &&
    listOf(value.nodes, isInverseNode) &&
    listOf(value.prompts, isInversePrompt) &&
    listOf(value.added, isInverseAdded, AGENT_GRAPH_LIMITS.operations * 3) &&
    listOf(value.removed, isInverseRemoved)
  );
}

export function isAgentGraphOperation(
  value: unknown
): value is AgentGraphOperation {
  if (!isRecord(value)) {
    return false;
  }
  switch (value.op) {
    case "create_node":
      return (
        typeof value.name === "string" &&
        isKind(value.kind) &&
        (value.upload === undefined || isId(value.upload)) &&
        isRecord(value.position) &&
        typeof value.position.x === "number" &&
        typeof value.position.y === "number" &&
        (value.text === undefined || typeof value.text === "string")
      );
    case "configure_node":
      return (
        isNodeRef(value.node) &&
        (value.upload === undefined ||
          value.upload === null ||
          isId(value.upload)) &&
        (value.parent === undefined ||
          value.parent === null ||
          isNodeRef(value.parent)) &&
        (value.revision === undefined || isRevision(value.revision)) &&
        (value.label === undefined ||
          (typeof value.label === "string" && value.label.length <= 160)) &&
        (value.position === undefined ||
          (isRecord(value.position) &&
            [value.position.x, value.position.y].every(
              (n) =>
                typeof n === "number" &&
                Number.isFinite(n) &&
                Math.abs(n) <= AGENT_GRAPH_LIMITS.position
            ))) &&
        [value.width, value.height].every(
          (n) =>
            n === undefined ||
            (typeof n === "number" &&
              Number.isFinite(n) &&
              n >= 1 &&
              n <= 10_000)
        ) &&
        (value.settings === undefined ||
          (isRecord(value.settings) &&
            isAgentWireValue(value.settings) &&
            JSON.stringify(value.settings).length <= 12_000))
      );
    case "set_prompt":
      return (
        isNodeRef(value.node) &&
        isField(value.field) &&
        typeof value.markdown === "string" &&
        (value.fieldRevision === undefined ||
          isRevision(value.fieldRevision)) &&
        (value.inputRevision === undefined || isRevision(value.inputRevision))
      );
    case "connect":
      return (
        isNodeRef(value.source) &&
        isId(value.sourceHandle) &&
        isNodeRef(value.target) &&
        isId(value.targetHandle) &&
        (value.inputRevision === undefined || isRevision(value.inputRevision))
      );
    case "disconnect":
      return isIdentity(value.wire) && isRevision(value.revision);
    default:
      return false;
  }
}
