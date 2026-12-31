import {
  CANVAS_NODES,
  type NodeIncarnation,
  readNodeIncarnation,
} from "@splayflo/sync";
import * as Y from "@splayflo/sync/document";
import type { MUSE_TEXT_PROMPT_FIELDS } from "@splayflo/wire";
import { agentPromptField, hasAgentPrompts } from "../graph/agentCatalog";

export type OwnerPromptTarget = {
  node: { id: string; incarnation: NodeIncarnation };
  field: keyof typeof MUSE_TEXT_PROMPT_FIELDS;
};

export function readOwnerPromptFragment(
  doc: Y.Doc,
  target: OwnerPromptTarget
): Y.XmlFragment | null {
  const node = doc.getMap(CANVAS_NODES).get(target.node.id);
  const incarnation = readNodeIncarnation(node);
  if (
    !(node instanceof Y.Map && hasAgentPrompts(node.get("type"))) ||
    incarnation === null ||
    incarnation.client !== target.node.incarnation.client ||
    incarnation.clock !== target.node.incarnation.clock
  ) {
    return null;
  }
  const data = node.get("data");
  const fragment =
    data instanceof Y.Map
      ? data.get(agentPromptField(node.get("type"), target.field).key)
      : null;
  return fragment instanceof Y.XmlFragment ? fragment : null;
}
