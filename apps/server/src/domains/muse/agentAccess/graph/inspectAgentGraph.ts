import { sharedCanvasPromptRevision as promptRevision } from "@splayflo/sync";
import * as Y from "@splayflo/sync/document";
import { TEXT_EDITOR_OUT_HANDLE } from "@splayflo/wire";
import {
  agentCard,
  agentPromptField,
  cardSettings,
  hasAgentPrompts,
} from "./agentCatalog";
import { AGENT_IMAGE_KINDS } from "./agentImageKinds";
import { readAgentPromptMarkdown } from "./agentPromptCodec";
import { textInputs, textOutputs } from "./agentTextSockets";
import {
  dataOf,
  identityOf,
  inputRevision,
  inputWires,
  nodesOf,
  ordered,
  readAgentWires,
  readPosition,
  revisionOf,
  selectedHistoryRevision,
  yRevision,
} from "./graphState";
import { UnsupportedPromptError } from "./promptTree";
import type {
  AgentHistoryRead,
  AgentNodeDetails,
  AgentNodeSummary,
  AgentPrompt,
  AgentPromptField,
  AgentText,
  AgentWire,
} from "./types";

export function noteText(
  history: AgentHistoryRead,
  nodeId: string
): AgentText & { revision: string | null } {
  const revision = selectedHistoryRevision(history);
  if (history.kind === "absent") {
    return { markdown: "", revision };
  }
  if (
    history.kind !== "present" ||
    history.record.nodeId !== nodeId ||
    history.record.schemaVersion !== 1
  ) {
    return {
      unavailable: "The Note's text History is unavailable.",
      revision: null,
    };
  }
  const { selectedVersionId, versions } = history.record;
  if (selectedVersionId === null) {
    return { markdown: "", revision };
  }
  const selected = versions.find(({ id }) => id === selectedVersionId);
  return typeof selected?.markdown === "string" && revision !== null
    ? { markdown: selected.markdown, revision }
    : {
        unavailable: "The Note's selected text version is unavailable.",
        revision: null,
      };
}

export { promptRevision };

function localPrompt(value: unknown): AgentText {
  if (!(value instanceof Y.XmlFragment)) {
    return {
      unavailable:
        "Open and save this prompt in Muse to update its stored format.",
    };
  }
  try {
    return { markdown: readAgentPromptMarkdown(value) };
  } catch (error) {
    if (error instanceof UnsupportedPromptError) {
      return { unavailable: error.message };
    }
    throw error;
  }
}

export function inspectAgentGraph({
  doc,
  readTextHistory,
  readOutput,
  focus,
  extended = false,
}: {
  doc: Y.Doc;
  readTextHistory(nodeId: string): AgentHistoryRead;
  readOutput?: (
    id: string,
    handle: string | null
  ) => { kind: string; text?: string } | null;
  focus?: ReadonlySet<string>;
  extended?: boolean;
}): {
  nodes: AgentNodeSummary[];
  edges: AgentWire[];
  details: AgentNodeDetails[];
} {
  const edges = readAgentWires(doc);
  const nodes: AgentNodeSummary[] = [];
  const details: AgentNodeDetails[] = [];
  const noteCache = new Map<string, ReturnType<typeof noteText>>();
  function readNote(id: string) {
    const cached = noteCache.get(id);
    if (cached) {
      return cached;
    }
    const note = noteText(readTextHistory(id), id);
    noteCache.set(id, note);
    return note;
  }
  const maps = nodesOf(doc);
  for (const [id, node] of ordered(maps)) {
    const identity = identityOf(id, node);
    if (identity === null || !(node instanceof Y.Map)) {
      continue;
    }
    const rawKind = node.get("type");
    const kind = typeof rawKind === "string" ? rawKind : "unknown";
    const data = dataOf(node);
    const name = data?.get("name");
    const parentId = node.get("parentId");
    const summary: AgentNodeSummary = {
      ...identity,
      kind,
      label:
        typeof name === "string" && name.trim() !== ""
          ? name
          : kind === "textEditor"
            ? "Note"
            : kind === "llmText"
              ? "Generate Text"
              : kind,
      position: readPosition(node.get("position")),
      parentId: typeof parentId === "string" ? parentId : null,
      detail:
        kind === "textEditor" ||
        kind === "llmText" ||
        AGENT_IMAGE_KINDS.has(kind) ||
        (extended && !!agentCard(kind)),
    };
    nodes.push(summary);
    if (focus !== undefined && !focus.has(id)) {
      continue;
    }
    const card = extended ? agentCard(kind) : undefined;
    const nativeInputs = textInputs(kind);
    const sockets = card
      ? card.inputs.map(({ handle, single }) => {
          const native = nativeInputs.find((i) => i.handle === handle);
          return {
            handle,
            label: native?.label ?? handle,
            cardinality: single ? "one" : "many",
            accepts: native?.accepts ?? [],
            editable: true,
          };
        })
      : nativeInputs;
    const inputs: AgentNodeDetails["inputs"] = sockets.map((socket) => ({
      ...socket,
      cardinality: socket.cardinality === "one" ? "one" : "many",
      revision: inputRevision(edges, id, socket.handle),
      wires: inputWires(edges, id, socket.handle),
    }));
    const prompts: AgentPrompt[] = [];
    if (kind === "llmText" || (extended && hasAgentPrompts(kind))) {
      const fields: AgentPromptField[] =
        kind === "chat" ? ["context"] : ["context", "user"];
      for (const field of fields) {
        const { key, handle } = agentPromptField(kind, field);
        const value = data?.get(key);
        const local = localPrompt(value);
        const wired = inputWires(edges, id, handle);
        const source = wired.length === 1 ? (wired[0] ?? null) : null;
        let effective = local;
        if (wired.length > 1) {
          effective = {
            unavailable:
              "Multiple wires drive this socket. Resolve the wires in Muse.",
          };
        } else if (source !== null) {
          const card = maps.get(source.source);
          const upstream = extended
            ? readOutput?.(source.source, source.sourceHandle)
            : null;
          effective =
            upstream?.kind === "text" && typeof upstream.text === "string"
              ? { markdown: upstream.text }
              : source.sourceHandle === TEXT_EDITOR_OUT_HANDLE &&
                  card instanceof Y.Map &&
                  card.get("type") === "textEditor"
                ? readNote(source.source)
                : {
                    unavailable:
                      "The upstream card's effective value is unavailable to agents.",
                  };
        }
        prompts.push({
          field,
          editable: wired.length === 0 && "markdown" in local,
          revision: promptRevision(value),
          inputRevision: inputRevision(edges, id, handle),
          local,
          effective,
          source,
        });
      }
    }
    details.push({
      ...summary,
      inputs,
      outputs: card
        ? card.outputs.map((o) => ({
            handle: o.handle,
            label: o.label,
            datatype: o.datatype,
            editable: true,
          }))
        : textOutputs(kind),
      ...(card && data
        ? {
            revision: revisionOf(yRevision(node)),
            settings: Object.fromEntries(
              cardSettings(card)
                .filter((key) => data.has(key))
                .map((key) => [key, data.get(key)])
            ),
          }
        : {}),
      prompts,
      ...(kind === "textEditor" ? { note: readNote(id) } : {}),
    });
  }
  return { nodes, edges, details };
}
