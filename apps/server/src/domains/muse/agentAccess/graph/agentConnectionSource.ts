import type * as Y from "yjs";
import { isRecord } from "@/types/typeguards";
import { agentCard } from "./agentCatalog";
import { dataOf, nodesOf, readAgentWires } from "./graphState";
import type { AgentWire } from "./types";

/** The browser projects pass-through datatypes locally. Recover them from the saved inputs. */
export function connectionSource(
  doc: Y.Doc,
  id: string,
  handle: unknown,
  wires: readonly AgentWire[] = readAgentWires(doc),
  seen = new Set<string>()
): { data: Record<string, unknown>; datatype: string | undefined } {
  const node = nodesOf(doc).get(id);
  const fields = node && dataOf(node)?.toJSON();
  const data: Record<string, unknown> = fields ?? {};
  const card = agentCard(node?.get("type"));
  const out = card?.outputs.find((o) => o.handle === handle);
  let datatype = out?.datatype;
  if (seen.has(id) || seen.size >= 128) {
    return { data, datatype: undefined };
  }
  if (card && ["coalesce", "viewer", "reduce", "trim"].includes(card.kind)) {
    const media = data.media;
    if (isRecord(media) && typeof media.kind === "string") {
      datatype = media.kind;
    } else if (typeof data.datatype === "string") {
      datatype = data.datatype;
    } else {
      const inputs = wires.filter((e) => e.target === id);
      // A Replace result may loop back into its own Coalesce.
      const source =
        inputs.find((e) => e.targetHandle === "coalesce-primary") ?? inputs[0];
      if (source) {
        datatype =
          connectionSource(
            doc,
            source.source,
            source.sourceHandle,
            wires,
            new Set([...seen, id])
          ).datatype ?? datatype;
      }
    }
    if (datatype) {
      data.datatype = datatype;
    }
  }
  return { data, datatype };
}
