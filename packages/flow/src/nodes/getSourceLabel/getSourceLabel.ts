import { readChatPromptOutput } from "@/nodes/chat/readChatPromptOutput";
import { readSelectedItem } from "@/nodes/select/selectedOutput";
import { selectItemLabel } from "@/nodes/select/selectItemLabel";
import { kindTitleFor } from "@/stores/flowKindTitles";
import { outputLabelFor } from "@/stores/flowOutputLabels";
import { isRecord } from "@/utils/isRecord";

/**
 * The one source label. `data.name` is the user's, the kind title is the
 * fallback, and the `data.kind` / `node.id` tail preserves the old LLM copy's
 * behaviour for a node whose kind is not in the registry — without it an
 * unregistered node would render a blank label. Given the wire's source
 * handle, a kind with several named outputs adds the output's name
 * ("Compose · Original image"), so its wires can be told apart.
 */
export function getSourceLabel(
  node: {
    id: string;
    type?: string;
    data: unknown;
  },
  sourceHandle?: string | null,
  labels = { kindTitleFor, outputLabelFor }
): string {
  const name = nodeName(node, labels.kindTitleFor);
  const data = isRecord(node.data) ? node.data : {};
  const kind =
    node.type ?? (typeof data.kind === "string" ? data.kind : undefined);
  const selected =
    kind === "select" ? readSelectedItem(data, sourceHandle) : undefined;
  const output =
    sourceHandle === undefined || sourceHandle === null
      ? ""
      : selected
        ? selectItemLabel(selected)
        : (readChatPromptOutput(data, sourceHandle)?.name ??
          labels.outputLabelFor(kind, sourceHandle));
  return output === "" ? name : `${name} · ${output}`;
}

function nodeName(
  node: { id: string; type?: string; data: unknown },
  titleFor: typeof kindTitleFor
): string {
  const data = isRecord(node.data) ? node.data : {};
  const name = typeof data.name === "string" ? data.name.trim() : "";
  if (name !== "") {
    return name;
  }
  const kindTitle = titleFor(node.type);
  if (kindTitle !== "") {
    return kindTitle;
  }
  const kind = typeof data.kind === "string" ? data.kind : "";
  return kind === "" ? node.id : kind;
}
