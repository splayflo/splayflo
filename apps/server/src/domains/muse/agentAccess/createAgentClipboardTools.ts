import { readClipboard } from "@splayflo/flow/headless";
import { collectMediaReferences, sharedCanvasRevision } from "@splayflo/sync";
import {
  type AgentToolContext,
  binding,
  unavailable,
} from "./createAgentToolContext";
import {
  copyAgentSelection,
  pasteAgentSelection,
} from "./graph/agentClipboard";
import { editAgentSelection } from "./graph/editAgentSelection";
import { RECOVERY_HISTORY_MS } from "./pruneAgentPrivateData";
import type { AgentActor } from "./types";
export function createAgentClipboardTools({
  access,
  authorized,
  edits,
  refs,
  holds,
}: AgentToolContext) {
  return {
    clipboard(
      actor: AgentActor,
      canvas: string,
      action: "copy" | "cut" | "paste" | "duplicate",
      revision: string,
      requestId: string,
      ids: string[],
      clipboard?: string,
      point?: { x: number; y: number }
    ) {
      const token = clipboard ? refs.open(clipboard) : null;
      const source =
        token?.kind === "clipboard"
          ? authorized(
              actor,
              refs.seal({ ...token, kind: "canvas" }),
              "view",
              (ctx) => {
                const receipt = access.store.management(
                  actor,
                  `clipboard:${ctx.connection.id}:${ctx.canvas.canvasId}`,
                  token.receipt
                );
                return receipt &&
                  receipt.recordedAt > Date.now() - RECOVERY_HISTORY_MS
                  ? readClipboard(receipt.outcome)
                  : null;
              }
            )
          : null;
      if (action === "paste" && !source) {
        return unavailable();
      }
      return (
        authorized(
          actor,
          canvas,
          action === "copy" ? "view" : "edit",
          (ctx) => {
            const key =
              "clipboard-edit:" +
              actor.connectionId +
              ":" +
              ctx.canvas.canvasId;
            const fingerprint = sharedCanvasRevision([
              action,
              revision,
              ids,
              clipboard,
              point,
              ctx.canvas.sharingRevision,
            ]);
            const prior = access.store.management(actor, key, requestId);
            if (prior) {
              return prior.fingerprint === fingerprint
                ? prior.outcome
                : { kind: "refused", code: "request_reused" };
            }
            const manifest = ctx.tx.readManifest();
            if (!manifest || sharedCanvasRevision(manifest) !== revision) {
              return { kind: "refused", code: "conflict" };
            }
            const payload = source ?? copyAgentSelection(ctx, ids);
            if (
              !payload ||
              payload.nodes.length > 512 ||
              JSON.stringify(payload).length > 4 * 1024 * 1024
            ) {
              return { kind: "refused", code: "selection_unavailable" };
            }
            if (
              [...collectMediaReferences(payload)].some(
                (hash) => !holds(actor.personId, hash)
              )
            ) {
              return unavailable();
            }
            const at = Date.now();
            const mutate = () => {
              let result: Record<string, unknown>;
              if (action === "duplicate" || action === "paste") {
                result = pasteAgentSelection(ctx, payload, point);
              } else {
                if (action === "cut") {
                  const removed = editAgentSelection(
                    ctx,
                    "delete",
                    payload.nodes.map((n) => n.id),
                    undefined,
                    (node) =>
                      edits.busy(
                        actor.personId,
                        ctx.canvas.canvasId,
                        ctx.tx,
                        node
                      )
                  );
                  if (removed.kind !== "saved") {
                    return removed;
                  }
                  if (!ctx.tx.writeCanvas(at, true)) {
                    throw new Error("Could not save cut");
                  }
                }
                access.store.writeManagement(
                  actor,
                  `clipboard:${ctx.connection.id}:${ctx.canvas.canvasId}`,
                  requestId,
                  fingerprint,
                  payload,
                  at
                );
                result = {
                  kind: "copied",
                  clipboard: refs.seal({
                    ...binding(ctx),
                    kind: "clipboard",
                    receipt: requestId,
                  }),
                  nodes: payload.nodes.length,
                  edges: payload.edges.length,
                };
              }
              return result;
            };
            const result =
              action === "copy"
                ? mutate()
                : edits.trackSelection(ctx, `Clipboard ${action}`, mutate);
            if (result.kind !== "refused") {
              access.store.writeManagement(
                actor,
                key,
                requestId,
                fingerprint,
                result,
                at
              );
            }
            return result;
          }
        ) ?? unavailable()
      );
    },
  };
}
