import type { InputPlan } from "@splayflo/models/contracts/types";
import type { MediaRef } from "@/assets/types";
import { buildMediaRef } from "@/nodes/llm/buildMediaRef";
import type { InputInventory } from "@/nodes/llm/inputRouting/types";
import {
  LABEL_PICTURE_MISSING,
  LABEL_PICTURE_UNREADABLE,
  LABEL_TOO_LONG,
} from "./constants";
import { labelIssues } from "./labelIssues";
import { ownNodeName } from "./ownNodeName";
import type { FrameFit, LabeledReferencesConfig } from "./types";

type FrameRunResult =
  | {
      ok: true;
      /** valueKey → the framed picture, stored, in send order. */
      framed: ReadonlyMap<string, MediaRef>;
      /** The names as the prompt's sentences spell them, in send order. */
      names: readonly string[];
    }
  | { ok: false; error: string };

/**
 * Frames every picture a ready plan sends as a Reference with its source
 * node's name, and stores each frame so it uploads like any picture. Refuses
 * the run when a label cannot be made.
 */
export async function frameReferencesForRun(args: {
  plan: Extract<InputPlan, { state: "ready" }>;
  inventory: InputInventory;
  nodes: readonly { id: string; data: unknown }[];
  edges: readonly { id: string; source: string }[];
  config: LabeledReferencesConfig;
  /** The model's reference size cap, which each frame is drawn within. */
  fit?: FrameFit;
  get: (hash: string) => Promise<Blob | undefined>;
  put: (blob: Blob) => Promise<string>;
}): Promise<FrameRunResult> {
  const { config, inventory } = args;
  const references: {
    valueKey: string;
    edgeId: string;
    name: string | undefined;
    picture: MediaRef & { kind: "image" };
  }[] = [];
  for (const assignment of args.plan.assignments) {
    if (
      assignment.role !== "references" ||
      references.some((item) => item.valueKey === assignment.valueKey)
    ) {
      continue;
    }
    const picture = inventory.images.get(assignment.valueKey);
    if (picture?.kind !== "image") {
      return { ok: false, error: LABEL_PICTURE_MISSING };
    }
    const sourceId = args.edges.find(
      (edge) => edge.id === assignment.connectionKey
    )?.source;
    references.push({
      valueKey: assignment.valueKey,
      edgeId: assignment.connectionKey,
      name: ownNodeName(args.nodes.find((node) => node.id === sourceId)),
      picture,
    });
  }
  const [issue] = labelIssues(references, config, args.fit).values();
  if (issue !== undefined) {
    return { ok: false, error: issue };
  }

  const framed = new Map<string, MediaRef>();
  const names: string[] = [];
  for (const reference of references) {
    // labelIssues refused every reference without a name.
    const name = reference.name ?? "";
    const source = await args.get(reference.picture.assetId);
    if (!source) {
      return { ok: false, error: LABEL_PICTURE_MISSING };
    }
    let result: Awaited<ReturnType<LabeledReferencesConfig["frame"]>>;
    try {
      result = await config.frame(source, name, args.fit);
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      };
    }
    if ("refused" in result) {
      return { ok: false, error: LABEL_TOO_LONG };
    }
    const assetId = await args.put(result.blob);
    const extension = result.blob.type === "image/webp" ? "webp" : "jpg";
    const ref = buildMediaRef({
      assetId,
      blob: result.blob,
      kind: "image",
      decoded: { width: result.width, height: result.height },
      name: `labeled_${assetId.slice(0, 8)}.${extension}`,
    });
    if (!ref) {
      return { ok: false, error: LABEL_PICTURE_UNREADABLE };
    }
    framed.set(reference.valueKey, ref);
    names.push(config.displayName(name));
  }
  return { ok: true, framed, names };
}
