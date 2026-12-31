import { planOutputRemoval } from "@splayflo/flow/headless";
import { isGenerationAudioTakeSet, sharedCanvasRevision } from "@splayflo/sync";
import { isRecord } from "@/types/typeguards";
import { type AgentToolContext, unavailable } from "./createAgentToolContext";
import {
  editAgentSelection,
  type SelectionAction,
} from "./graph/editAgentSelection";
import { dataOf, nodesOf } from "./graph/graphState";
import { placeAgentPrompt } from "./graph/placeAgentPrompt";
import type { AgentActor } from "./types";

export function createAgentGraphTools({
  access,
  authorized,
  edits,
}: AgentToolContext) {
  return {
    selection(
      actor: AgentActor,
      canvas: string,
      action: SelectionAction,
      ids: string[],
      revision: string,
      requestId: string,
      role?: string,
      point?: { x: number; y: number },
      layer?: unknown
    ) {
      return (
        authorized(actor, canvas, "edit", (ctx) => {
          const key = `selection:${actor.connectionId}:${ctx.canvas.canvasId}`;
          const fingerprint = sharedCanvasRevision([
            action,
            ids,
            revision,
            role ?? null,
            point ?? null,
            layer ?? null,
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
          const result = edits.trackSelection(
            ctx,
            `Edit selection (${action})`,
            () => {
              const result = editAgentSelection(
                ctx,
                action,
                ids,
                role,
                (node) =>
                  edits.busy(actor.personId, ctx.canvas.canvasId, ctx.tx, node),
                point,
                layer
              );
              if (result.kind === "saved") {
                const at = Date.now();
                if (!ctx.tx.writeCanvas(at, true)) {
                  throw new Error("Selection edit did not commit");
                }
              }
              return result;
            }
          );
          if (result.kind === "saved") {
            const at = Date.now();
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
        }) ?? unavailable()
      );
    },
    promptNote(
      actor: AgentActor,
      canvas: string,
      node: string,
      revision: string,
      handle: string,
      action: "place" | "update",
      noteRevision?: string
    ) {
      return (
        authorized(actor, canvas, "edit", (ctx) =>
          placeAgentPrompt(
            ctx,
            edits,
            node,
            revision,
            handle,
            action,
            noteRevision
          )
        ) ?? unavailable()
      );
    },
    editNote(
      actor: AgentActor,
      canvas: string,
      node: string,
      revision: string,
      change: { append: string } | { remove: string }
    ) {
      return (
        authorized(actor, canvas, "edit", (ctx) => {
          const current = ctx.tx.readHistory("text", node);
          if (current.kind !== "absent" && current.kind !== "present") {
            return unavailable();
          }
          if (
            sharedCanvasRevision(
              current.kind === "present" ? current.record : null
            ) !== revision
          ) {
            return { kind: "refused", code: "conflict" };
          }
          return ctx.tx.editNote(node, change, Date.now())
            ? { kind: "saved" }
            : unavailable();
        }) ?? unavailable()
      );
    },
    audioTake(
      actor: AgentActor,
      canvas: string,
      node: string,
      version: string,
      trackId: string,
      revision: string,
      cardRevision: string
    ) {
      return (
        authorized(actor, canvas, "edit", (ctx) => {
          const map = nodesOf(ctx.graph.doc).get(node),
            fields = map && dataOf(map),
            h = ctx.tx.readHistory("llm", node);
          if (
            !fields ||
            map?.get("type") !== "llmAudio" ||
            h.kind !== "present"
          ) {
            return unavailable();
          }
          if (
            sharedCanvasRevision(h.record) !== revision ||
            h.record.selectedVersionId !== version
          ) {
            return { kind: "refused", code: "conflict" };
          }
          const takes = h.record.versions.find(
            (v) => v.id === version
          )?.audioTakes;
          const chosen =
            isGenerationAudioTakeSet(takes) &&
            takes.slots.find(
              (s) => s.status === "ready" && s.trackId === trackId
            );
          if (!chosen || chosen.status !== "ready") {
            return unavailable();
          }
          const choices = fields.get("audioTakeChoices");
          const selected = isRecord(choices) ? choices : {};
          if (sharedCanvasRevision(selected) !== cardRevision) {
            return { kind: "refused", code: "conflict" };
          }
          if (selected[version] === trackId) {
            return { kind: "selected", trackId };
          }
          return edits.trackSelection(ctx, "Choose audio take", () => {
            fields.set("audioTakeChoices", { ...selected, [version]: trackId });
            if (!ctx.tx.writeCanvas(Date.now(), true)) {
              throw new Error("Could not save audio take");
            }
            return { kind: "selected", trackId };
          });
        }) ?? unavailable()
      );
    },
    history(
      actor: AgentActor,
      canvas: string,
      node: string,
      kind: "llm" | "chat" | "text",
      selection?: { version: string; revision: string; remove?: boolean },
      page?:
        | { offset: number; revision: string }
        | { version: string; offset: number }
    ) {
      return (
        authorized(actor, canvas, selection ? "edit" : "view", (ctx) => {
          if (selection && kind === "chat") {
            return { kind: "refused", code: "unsupported_selection" };
          }
          const h = ctx.tx.readHistory(kind, node);
          if (h.kind === "absent") {
            if (selection || page) {
              return unavailable();
            }
            return {
              kind: "history",
              revision: sharedCanvasRevision(null),
              selectedVersionId: null,
              versions: [],
            };
          }
          if (h.kind !== "present") {
            return unavailable();
          }
          const revision = sharedCanvasRevision(h.record);
          if (selection) {
            if (revision !== selection.revision) {
              return { kind: "refused", code: "conflict" };
            }
            if (selection.remove) {
              if (kind !== "llm") {
                return { kind: "refused", code: "unsupported_removal" };
              }
              const plan = planOutputRemoval(
                h.record.versions,
                h.record.selectedVersionId,
                selection.version
              );
              return plan &&
                ctx.tx.removeOutputVersion(
                  node,
                  selection.version,
                  plan.selectedVersionId,
                  Date.now()
                )
                ? { kind: "removed", selectedVersionId: plan.selectedVersionId }
                : unavailable();
            }
            return ctx.tx.selectHistory(
              kind,
              node,
              selection.version,
              Date.now()
            )
              ? { kind: "selected" }
              : unavailable();
          }
          const describe = (v: (typeof h.record.versions)[number]) => {
            const text = v.markdown ?? v.text;
            return {
              id: v.id,
              number: v.number,
              createdAt: v.createdAt ?? v.startedAt,
              finishedAt: v.finishedAt,
              role: v.role,
              replyTo: v.replyTo,
              status: v.status,
              parentVersionId: v.parentVersionId,
              origin: v.origin,
              media: v.media,
              model: isRecord(v.gen) ? v.gen.modelRef : undefined,
              textLength: typeof text === "string" ? text.length : 0,
              text: typeof text === "string" ? text.slice(0, 2000) : undefined,
            };
          };
          if (page && "version" in page) {
            const entry = h.record.versions.find((v) => v.id === page.version);
            if (!entry) {
              return unavailable();
            }
            const value = entry.markdown ?? entry.text;
            const text = typeof value === "string" ? value : "";
            if (page.offset > text.length) {
              return { kind: "refused", code: "range_unavailable" };
            }
            const end = Math.min(text.length, page.offset + 32_768);
            return {
              kind: "version",
              revision,
              version: {
                ...describe(entry),
                attachments: entry.attachments,
                request: entry.request,
                usage: entry.usage,
                audioTakes: entry.audioTakes,
                ...(kind === "llm" && isGenerationAudioTakeSet(entry.audioTakes)
                  ? (() => {
                      const n = nodesOf(ctx.graph.doc).get(node);
                      const choices = n && dataOf(n)?.get("audioTakeChoices"),
                        saved = isRecord(choices) ? choices : {};
                      return {
                        trackId:
                          saved[entry.id] ?? entry.audioTakes.primaryTrackId,
                        takeRevision: sharedCanvasRevision(saved),
                      };
                    })()
                  : {}),
              },
              text: text.slice(page.offset, end),
              nextOffset: end < text.length ? end : null,
            };
          }
          if (page && page.revision !== revision) {
            return { kind: "refused", code: "conflict" };
          }
          const offset = page?.offset ?? 0,
            end = offset + 25;
          return {
            kind: "history",
            revision,
            selectedVersionId: h.record.selectedVersionId,
            versions: h.record.versions.slice(offset, end).map(describe),
            nextPage:
              end < h.record.versions.length ? { offset: end, revision } : null,
          };
        }) ?? unavailable()
      );
    },
  };
}
