import type { ContractRegistry } from "@splayflo/models/contracts/types";
import { collectMediaReferences, sharedCanvasRevision } from "@splayflo/sync";
import { decodeGenerationPut, isReplaceGenerationChild } from "@splayflo/wire";
import { checkMuseAction } from "@/core/llm/contracts/checkMuseAction";
import { generationNodeModality } from "@/domains/muse/generation/readGenerationTarget";
import { isRecord } from "@/types/typeguards";
import { agentAvailabilityNotice } from "./agentAvailabilityNotice";
import { dataOf, identityOf, nodesOf } from "./graph/graphState";
import type { AgentCanvasRead } from "./types";
import { unresolvedVideoReference } from "./unresolvedVideoReference";

/** Accept the editor's frozen inputs, never a caller-selected target, run ID, or owner. */
export function prepareAgentSubmission(
  ctx: AgentCanvasRead,
  nodeId: string,
  registry: ContractRegistry,
  mock: boolean,
  batchId: string,
  spec: unknown,
  resolveUpload: (token: string) => unknown,
  holds: (hash: string) => boolean
) {
  const refused = (code: string) => ({ kind: "refused" as const, code });
  const node = nodesOf(ctx.graph.doc).get(nodeId),
    identity = identityOf(nodeId, node);
  const kind = generationNodeModality(node?.get("type"));
  const modelRef = node && dataOf(node)?.get("modelRef");
  if (!(kind && identity) || typeof modelRef !== "string") {
    return refused("unsupported_node");
  }
  if (!registry.lookupApprovedModel(modelRef)) {
    return {
      ...refused("unsupported_node"),
      ...agentAvailabilityNotice("model-unavailable", modelRef),
    };
  }
  if (
    !(isRecord(spec) && Array.isArray(spec.children) && spec.children.length) ||
    spec.children.length > 8 ||
    !Array.isArray(spec.uploads) ||
    spec.uploads.length > 128 ||
    typeof spec.revision !== "string"
  ) {
    return refused("invalid_submission");
  }
  const manifest = ctx.tx.readManifest();
  if (!manifest || spec.revision !== sharedCanvasRevision(manifest)) {
    return refused("stale_plan");
  }
  const command = decodeGenerationPut({
    version: 1,
    canvasId: ctx.canvas.canvasId,
    nodeId,
    incarnation: identity.incarnation,
    kind,
    batchId,
    startedAt: Date.now(),
    firstAttemptStoreId: ctx.canvas.storeId,
    timeZone: spec.timeZone ?? "UTC",
    children: spec.children.map((c, index) =>
      isRecord(c)
        ? {
            ...c,
            launchIndex: index,
            runId:
              {
                audio: "aj_",
                image: "ij_",
                model: "mj_",
                text: "tj_",
                video: "vj_",
              }[kind] + crypto.randomUUID(),
          }
        : null
    ),
  });
  if (
    !command ||
    command.children.some(
      (child) =>
        child.submission.modelRef !== modelRef ||
        (node?.get("type") === "replace"
          ? !isReplaceGenerationChild(child)
          : child.submission.action !== undefined ||
            child.submission.inputs.some((input) =>
              input.inputKey.startsWith("replace:")
            )) ||
        checkMuseAction(registry, child.submission) !== undefined ||
        child.submission.mock !== mock ||
        !registry.lookup(modelRef, child.submission.operationId)
    )
  ) {
    return refused("invalid_submission");
  }
  if (
    kind === "video" &&
    command.children.some(
      (child) =>
        unresolvedVideoReference({
          ...child.submission,
          outputModality: "video",
        }) !== undefined
    )
  ) {
    return refused("missing_reference");
  }
  const requested = new Set<string>();
  for (const child of command.children) {
    for (const hash of [
      ...Object.values(child.assets),
      ...child.originals,
      ...collectMediaReferences(child.gen),
    ]) {
      requested.add(hash);
    }
  }
  if (requested.size) {
    const visible = collectMediaReferences(
      ctx.graph.doc.getMap("nodes").toJSON()
    );
    for (const token of spec.uploads) {
      const file = typeof token === "string" ? resolveUpload(token) : null;
      if (!isRecord(file) || typeof file.assetId !== "string") {
        return refused("unavailable");
      }
      visible.add(file.assetId);
    }
    // A selected or retained result may live only in its History.
    for (const [id] of nodesOf(ctx.graph.doc)) {
      if ([...requested].every((hash) => visible.has(hash))) {
        break;
      }
      for (const type of ["chat", "llm"] as const) {
        const history = ctx.tx.readHistory(type, id);
        if (history.kind === "present") {
          for (const hash of collectMediaReferences(history.record)) {
            visible.add(hash);
          }
        }
      }
    }
    if ([...requested].some((hash) => !(visible.has(hash) && holds(hash)))) {
      return refused("unavailable");
    }
  }
  const ops = [
    ...new Set(command.children.map((c) => c.submission.operationId)),
  ];
  return {
    kind: "ready" as const,
    command,
    revision: sharedCanvasRevision([
      spec.children,
      spec.timeZone ?? "UTC",
      spec.revision,
      mock,
      modelRef,
    ]),
    count: command.children.length,
    modelRef,
    operation: ops.join(", "),
  };
}
