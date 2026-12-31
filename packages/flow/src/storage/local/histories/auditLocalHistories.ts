import type { FlowCanvasSnapshot } from "@/canvases/types";
import { LIST_UNKNOWN_REASON } from "@/storage/constants";
import type {
  CanvasListEntry,
  FlowStorage,
  HistoryKind,
  Read,
} from "@/storage/types";
import { readChatHistory } from "./readChatHistory";
import { readLlmHistory } from "./readLlmHistory";
import { readTextEditorHistory } from "./readTextEditorHistory";

/** Each kind's read, the one `hydrate` uses, in the order a node's findings are listed. */
const HISTORY_READS: [
  HistoryKind,
  (canvasId: string, nodeId: string) => Promise<Read<unknown>>,
][] = [
  ["llm", readLlmHistory],
  ["textEditor", readTextEditorHistory],
  ["chat", readChatHistory],
];

export type UnreadableHistoryFinding = {
  kind: HistoryKind;
  canvasId: string;
  canvasName: string;
  nodeId: string;
  reason: string;
};

export type HistoryAudit = {
  /** Listed canvases whose snapshot was read (or that have none stored). */
  canvasesRead: number;
  /** Listed canvases whose snapshot could not be read (or has not arrived); their nodes are not counted. */
  canvasesUnreadable: string[];
  /** Nodes on a listed canvas whose history cannot be read: each opens blocked. */
  unreadable: UnreadableHistoryFinding[];
  /** `unreadable`, counted by reason. */
  byReason: Record<string, number>;
};

/**
 * Counts the nodes that will open with "This history could not be read":
 * every node of every listed canvas whose stored history of any kind (LLM,
 * text editor, chat) fails validation. It reads with the same functions
 * `hydrate` uses, takes no lease and writes nothing. Dev builds put it on
 * `window.flowAuditHistories`.
 */
export async function auditLocalHistories(
  storage: FlowStorage
): Promise<HistoryAudit> {
  const list = await storage.canvases.list();
  let entries: CanvasListEntry[];
  switch (list.kind) {
    case "unreadable":
      throw new Error(`The canvas list could not be read: ${list.reason}`);
    case "unknown":
      throw new Error(
        `The canvas list could not be read: ${LIST_UNKNOWN_REASON}`
      );
    case "absent":
      entries = [];
      break;
    case "present":
      entries = list.value;
      break;
    default: {
      const _exhaustive: never = list;
      throw new Error(`Unhandled list answer: ${JSON.stringify(_exhaustive)}`);
    }
  }
  const audit: HistoryAudit = {
    canvasesRead: 0,
    canvasesUnreadable: [],
    unreadable: [],
    byReason: {},
  };
  for (const entry of entries) {
    const loaded = await storage.canvases.load(entry.id);
    let nodes: FlowCanvasSnapshot["nodes"];
    switch (loaded.kind) {
      case "unreadable":
      case "waiting":
        audit.canvasesUnreadable.push(entry.id);
        continue;
      case "absent":
        nodes = [];
        break;
      case "present":
        nodes = loaded.value.snapshot.nodes;
        break;
      default: {
        const _exhaustive: never = loaded;
        throw new Error(
          `Unhandled load answer: ${JSON.stringify(_exhaustive)}`
        );
      }
    }
    audit.canvasesRead += 1;
    for (const node of nodes) {
      for (const [kind, read] of HISTORY_READS) {
        const history = await read(entry.id, node.id);
        if (history.kind === "unreadable") {
          audit.unreadable.push({
            kind,
            canvasId: entry.id,
            canvasName: entry.name,
            nodeId: node.id,
            reason: history.reason,
          });
        }
      }
    }
  }
  for (const finding of audit.unreadable) {
    audit.byReason[finding.reason] = (audit.byReason[finding.reason] ?? 0) + 1;
  }
  return audit;
}
