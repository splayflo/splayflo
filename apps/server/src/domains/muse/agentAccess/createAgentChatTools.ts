import {
  type ChatPreparation,
  type ChatWire,
  planChatTurn,
  readChatCard,
  readChatReply,
  storeChatTurn,
} from "@splayflo/flow/headless";
import { resolveCatalogAccess } from "@splayflo/models";
import { sharedCanvasRevision } from "@splayflo/sync";
import * as Y from "@splayflo/sync/document";
import { checkAccess } from "@/core/auth/checkAccess";
import { operationAvailability } from "@/core/llm/catalog/operationAvailability";
import { serveLlmStream } from "@/core/llm/routes/serveLlmStream";

import { agentAvailabilityNotice } from "./agentAvailabilityNotice";
import { createAgentOutputs } from "./agentOutput";
import {
  type AgentToolContext,
  binding,
  matches,
  unavailable,
} from "./createAgentToolContext";
import { awaitsChatHistory } from "./createChatTurnStore";
import { readAgentPromptMarkdown } from "./graph/agentPromptCodec";
import {
  dataOf,
  identityOf,
  nodesOf,
  readAgentWires,
  sameIdentity,
} from "./graph/graphState";
import type { AgentActor, AgentCanvasRead } from "./types";

function chatInputs(ctx: AgentCanvasRead, node: string) {
  const map = nodesOf(ctx.graph.doc).get(node);
  if (map?.get("type") !== "chat") {
    return null;
  }
  const fields = dataOf(map),
    identity = identityOf(node, map);
  if (!(fields && identity)) {
    return null;
  }
  const raw = fields.get("contextPrompt");
  let context =
    raw instanceof Y.XmlFragment
      ? readAgentPromptMarkdown(raw)
      : typeof raw === "string"
        ? raw
        : "";
  const wired: ChatWire[] = [],
    output = createAgentOutputs(ctx);
  const inputs = readAgentWires(ctx.graph.doc).filter((e) => e.target === node);
  if (inputs.filter((e) => e.targetHandle === "chat-context").length > 1) {
    return null;
  }
  for (const e of inputs) {
    const result = output(e.source, e.sourceHandle);
    if (e.targetHandle === "chat-context") {
      if (result?.kind !== "text" || !result.text.trim()) {
        return null;
      }
      context = result.text;
      continue;
    }
    if (e.targetHandle !== "chat-in" || !e.sourceHandle) {
      return null;
    }
    const source = nodesOf(ctx.graph.doc).get(e.source);
    const name = source && dataOf(source)?.get("name");
    const base = {
      source: { nodeId: e.source, handle: e.sourceHandle },
      sourceLabel: typeof name === "string" ? name : "",
      index: wired.length + 1,
    };
    wired.push(
      result?.kind === "image"
        ? { ...base, kind: "image", media: result }
        : result?.kind === "text"
          ? { ...base, kind: "text", text: result.text }
          : { ...base, kind: "empty" }
    );
  }
  const h = ctx.tx.readHistory("chat", node);
  if (h.kind !== "absent" && h.kind !== "present") {
    return null;
  }
  const history = h.kind === "present" ? h.record : null;
  const data = fields.toJSON();
  const revision = sharedCanvasRevision([identity, ctx.tx.readManifest()]);
  return { data, history, context, wired, revision, identity };
}
async function scaleImage(blob: Blob, max: number) {
  const image = new Bun.Image(await blob.arrayBuffer());
  const { width, height } = await image.metadata();
  if (!(width && height) || width * height > 64 * 1024 * 1024) {
    throw new Error("Chat image is too large to decode");
  }
  const factor = Math.min(1, max / Math.max(width, height)),
    w = Math.max(1, Math.round(width * factor)),
    h = Math.max(1, Math.round(height * factor));
  if (factor === 1) {
    return { blob, width, height, scaled: false };
  }
  const bytes = await image.resize(w, h).webp({ quality: 90 }).toBuffer();
  return {
    blob: new Blob([Uint8Array.from(bytes)], { type: "image/webp" }),
    width: w,
    height: h,
    scaled: true,
  };
}

export function createAgentChatTools({
  deps,
  edits,
  authorized,
  access,
  holds,
  refs,
  loadCatalog,
}: AgentToolContext) {
  const active = edits.activeChats;
  return {
    acknowledgeChatReply(
      actor: AgentActor,
      canvas: string,
      nodeId: string,
      messageId: string,
      turnId: string,
      replyId: string
    ) {
      return (
        authorized(actor, canvas, "edit", (ctx) => {
          if (
            !ctx.connection.execution ||
            nodesOf(ctx.graph.doc).get(nodeId)?.get("type") !== "chat"
          ) {
            return unavailable();
          }
          const history = ctx.tx.readHistory("chat", nodeId);
          if (
            history.kind !== "present" ||
            !history.record.versions.some(
              (v) =>
                v.role === "assistant" &&
                v.replyTo === messageId &&
                v.id === replyId
            )
          ) {
            return { kind: "refused", code: "reply_unavailable" };
          }
          return edits.turns.acknowledgeLegacy(
            actor.personId,
            ctx.canvas.canvasId,
            nodeId,
            messageId,
            turnId
          )
            ? { kind: "acknowledged", message: messageId, reply: replyId }
            : { kind: "refused", code: "turn_changed" };
        }) ?? unavailable()
      );
    },
    async chat(
      actor: AgentActor,
      canvas: string,
      node: string,
      action: "prepare" | "send" | "status" | "stop",
      mock: boolean,
      text: string,
      retry?: string,
      plan?: string
    ) {
      const gen = deps.generation,
        usage = deps.usage;
      if (!(gen && usage)) {
        return unavailable();
      }
      const scope = authorized(actor, canvas, "edit", (ctx) => {
        const map = nodesOf(ctx.graph.doc).get(node),
          identity = identityOf(node, map);
        return ctx.connection.execution &&
          map?.get("type") === "chat" &&
          identity
          ? { bound: binding(ctx), identity }
          : null;
      });
      if (!scope) {
        return unavailable();
      }
      const token = plan ? refs.open(plan) : null;
      const key = sharedCanvasRevision([
        actor.personId,
        actor.storeId,
        scope.bound.canvasId,
        scope.identity,
      ]);
      const receipt = `chat:${actor.connectionId}:${key}`;
      if (
        action !== "prepare" &&
        (token?.kind !== "chat" ||
          !matches(scope.bound, token) ||
          token.nodeId !== node)
      ) {
        return unavailable();
      }
      const id = token?.kind === "chat" ? token.turn : crypto.randomUUID();
      const at = token?.kind === "chat" ? token.at : Date.now();
      const pending = active.get(key);
      const observed = access.store.management(actor, receipt, id);
      const terminal = access.store.management(actor, `${receipt}:end`, id);
      if (action === "status" || action === "stop") {
        if (!observed) {
          return unavailable();
        }
        if (terminal) {
          return terminal.outcome;
        }
        if (pending?.id !== id) {
          return { kind: "interrupted", turn: id };
        }
        if (action === "stop") {
          pending.controller.abort();
        }
        return {
          kind: action === "stop" ? "stopping" : "streaming",
          text: pending.text,
          turn: id,
        };
      }
      if (
        action === "send" &&
        (token?.kind !== "chat" || token.mock !== mock)
      ) {
        return unavailable();
      }
      if (observed) {
        return observed.fingerprint ===
          sharedCanvasRevision([mock, text, retry ?? null])
          ? observed.outcome
          : unavailable();
      }
      const { canvasId } = scope.bound;
      if (pending || edits.turns.running(actor.personId, canvasId, node)) {
        return { kind: "refused", code: "chat_busy" };
      }
      const previous = retry
        ? edits.turns.latest(actor.personId, canvasId, node, retry)
        : undefined;
      if (previous?.state === "legacy_complete") {
        return {
          kind: "refused",
          code: "chat_delivery_uncertain",
          recovery: {
            action: "acknowledge_reply",
            turn: previous.turnId,
            retry,
          },
          message:
            "Review node_history and select the saved assistant reply to this message. Acknowledging it releases the hold and runs no model.",
        };
      }
      const person = gen.readOwner(actor.personId);
      if (!person) {
        return unavailable();
      }
      if (!checkAccess(person, { kind: "generate", mock })) {
        return {
          ...unavailable(),
          ...agentAvailabilityNotice("person-denied"),
        };
      }
      const catalog = await loadCatalog();
      const source = authorized(actor, canvas, "edit", (ctx) =>
        ctx.connection.execution ? chatInputs(ctx, node) : null
      );
      if (!source) {
        return { kind: "refused", code: "chat_input_unavailable" };
      }
      if (!sameIdentity(source.identity, scope.identity)) {
        return unavailable();
      }
      if (!catalog) {
        return {
          ...unavailable(),
          ...agentAvailabilityNotice("catalog-unavailable"),
        };
      }
      const { registry, fallback } = catalog;
      const saved = source.data.modelRef;
      const modelRef = readChatCard(source.data).modelRef;
      // A legacy reader may default a retired model to a different provider.
      // Require an explicit selection before sending the conversation.
      if (typeof saved === "string" && saved && saved !== modelRef) {
        return {
          ...unavailable(),
          ...agentAvailabilityNotice("model-unavailable", saved),
        };
      }
      const model = resolveCatalogAccess({
        models: fallback.filter((m) => m.id === modelRef),
        registry,
        modality: "text",
        availability: (m) =>
          operationAvailability({
            host: m.host,
            mock,
            person,
            route: gen.resolveHost(m.id, mock),
          }),
      })[0];
      if (!model) {
        return {
          ...unavailable(),
          ...agentAvailabilityNotice("model-unavailable", modelRef),
        };
      }
      const operation = model.operationProjection?.selectionPolicy.outputs.find(
        (item) => item.modality === "text"
      )?.defaultOperationId;
      const availability = model.operationSummaries?.find(
        (item) => item.operationId === operation
      )?.availability;
      if (availability?.state !== "available") {
        return {
          ...unavailable(),
          ...agentAvailabilityNotice(
            availability?.reason ?? "route-unavailable",
            model.id
          ),
        };
      }
      const lastTurn =
        edits.turns.latest(actor.personId, canvasId, node)?.turnId ?? null;
      const retryDecision = (history: typeof source.history) => ({
        observed: previous?.turnId ?? null,
        delivered:
          history?.versions.some(
            (v) =>
              v.role === "assistant" &&
              v.replyTo === retry &&
              (!awaitsChatHistory(previous?.state) || v.id === previous?.turnId)
          ) === true,
      });
      if (
        previous?.state === "interrupted" ||
        (awaitsChatHistory(previous?.state) &&
          !retryDecision(source.history).delivered)
      ) {
        return {
          kind: "refused",
          code: "chat_delivery_uncertain",
          message:
            "Check History. Send a new message to request a separate run.",
        };
      }
      const revision = sharedCanvasRevision([
        source.revision,
        lastTurn,
        model.id,
        mock,
        text,
        retry ?? null,
      ]);
      if (
        action === "send" &&
        (token?.kind !== "chat" || revision !== token.revision)
      ) {
        return { kind: "refused", code: "stale_plan" };
      }
      const permitted = (who: AgentActor) => {
        const currentPerson = gen.readOwner(who.personId);
        return (
          !!currentPerson &&
          checkAccess(currentPerson, { kind: "generate", mock }) &&
          authorized(
            who,
            canvas,
            "edit",
            (ctx) =>
              ctx.connection.execution &&
              matches(binding(ctx), scope.bound) &&
              sharedCanvasRevision(
                identityOf(node, nodesOf(ctx.graph.doc).get(node))
              ) === sharedCanvasRevision(scope.identity)
          ) === true
        );
      };
      const prepared = await planChatTurn({
        ...source,
        model,
        nodeId: node,
        mock,
        text,
        retry,
        userId: id,
        now: at,
        io: {
          scale: scaleImage,
          getMedia: async (hash) => {
            if (!(permitted(actor) && holds(actor.personId, hash))) {
              return undefined;
            }
            const file = await deps.media.open(hash);
            if (!(file && permitted(actor))) {
              return undefined;
            }
            return Bun.file(file.path, { type: file.mediaType });
          },
        },
      });
      if (!prepared.ok) {
        return {
          kind: "refused",
          code: "chat_not_ready",
          message: prepared.error,
        };
      }
      if (!permitted(actor)) {
        return unavailable();
      }
      if (action === "prepare") {
        return {
          kind: "prepared",
          model: model.id,
          mode: mock ? "mock" : "billable",
          operation: prepared.facts.operationId,
          message: prepared.replyTo,
          attachments: prepared.user?.attachments.map((a) => a.label) ?? [],
          cacheWarningTokens: prepared.cacheWarningTokens,
          plan: refs.seal({
            ...scope.bound,
            kind: "chat",
            nodeId: node,
            turn: id,
            at,
            mock,
            revision,
          }),
        };
      }
      const put = deps.media.put;
      for (const [hash, blob] of prepared.copies) {
        if (holds(actor.personId, hash)) {
          continue;
        }
        const body = new Response(blob).body;
        if (!(put && body)) {
          return unavailable();
        }
        const saved = await put(actor.personId, hash, body, (commit) => {
          if (
            !authorized(actor, canvas, "edit", (ctx) => {
              if (!ctx.connection.execution) {
                return false;
              }
              commit();
              return true;
            })
          ) {
            throw new Error("Chat upload authority changed");
          }
        });
        if (!saved.ok) {
          return { kind: "refused", code: saved.code };
        }
      }
      const fingerprint = sharedCanvasRevision([mock, text, retry ?? null]);
      const claim = authorized(actor, canvas, "edit", (ctx) => {
        const prior = access.store.management(actor, receipt, id);
        if (prior) {
          return {
            replay: true,
            outcome:
              prior.fingerprint === fingerprint ? prior.outcome : unavailable(),
          };
        }
        if (active.has(key)) {
          return {
            replay: true,
            outcome: { kind: "refused", code: "chat_busy" },
          };
        }
        const current = ctx.connection.execution && chatInputs(ctx, node);
        if (
          !current ||
          current.revision !== source.revision ||
          (edits.turns.latest(actor.personId, canvasId, node)?.turnId ??
            null) !== lastTurn
        ) {
          return {
            replay: true,
            outcome: { kind: "refused", code: "stale_plan" },
          };
        }
        if (
          !edits.turns.claim(
            actor.personId,
            canvasId,
            node,
            id,
            prepared.replyTo,
            retry ? retryDecision(current.history) : undefined
          )
        ) {
          return {
            replay: true,
            outcome: { kind: "refused", code: "chat_busy" },
          };
        }
        if (prepared.user) {
          const h = storeChatTurn(
            ctx.canvas.canvasId,
            node,
            current.history,
            prepared.user,
            at
          );
          const v = h?.versions[0];
          if (!(v && ctx.tx.appendChatVersion(node, v, at))) {
            throw new Error("Could not save Chat message");
          }
        }
        const outcome = {
          kind: "accepted",
          turn: id,
          message: prepared.replyTo,
        };
        access.store.writeManagement(
          actor,
          receipt,
          id,
          fingerprint,
          outcome,
          at
        );
        return { replay: false, outcome };
      });
      if (!claim) {
        return unavailable();
      }
      if (claim.replay) {
        return claim.outcome;
      }
      const running = {
        id,
        personId: actor.personId,
        canvasId: scope.bound.canvasId,
        node,
        controller: new AbortController(),
        text: "",
      };
      active.set(key, running);
      const owner = {
        personId: actor.personId,
        storeId: actor.storeId,
        connectionId: actor.connectionId,
        credentialReference: actor.credentialReference,
      };
      let drained: Promise<"complete" | "interrupted"> | undefined;
      const finish = async (turn: Extract<ChatPreparation, { ok: true }>) => {
        const result = await readChatReply(
          turn,
          running.controller.signal,
          async () => {
            const form = new FormData();
            form.append("fields", JSON.stringify(turn.body.manifest));
            for (const blob of turn.body.files) {
              form.append("files", blob);
            }
            const request = new Request(
              new URL("/api/llm/stream", deps.origin).href,
              {
                method: "POST",
                headers: { origin: deps.origin },
                body: form,
                signal: running.controller.signal,
              }
            );
            const terminal = Promise.withResolvers<
              "complete" | "interrupted"
            >();
            const response = await serveLlmStream(
              request,
              person,
              "muse",
              usage,
              registry,
              () => permitted(owner),
              undefined,
              (outcome) => {
                drained = terminal.promise;
                terminal.resolve(outcome);
              }
            );
            if (response.ok) {
              drained = terminal.promise;
            }
            return response;
          },
          (delta) => {
            if (permitted(owner)) {
              running.text = (running.text + delta).slice(-32_768);
            } else {
              running.controller.abort();
            }
          }
        );
        const providerOutcome = await drained;
        authorized(owner, canvas, "edit", (ctx) => {
          if (
            !ctx.connection.execution ||
            sharedCanvasRevision(
              identityOf(node, nodesOf(ctx.graph.doc).get(node))
            ) !== sharedCanvasRevision(scope.identity)
          ) {
            return;
          }
          const now = Date.now();
          let outcome: Record<string, unknown> = {
            kind: result.status,
            turn: id,
            message: turn.replyTo,
          };
          if (result.status === "failed") {
            outcome = { ...outcome, error: result.error };
          } else {
            const h = ctx.tx.readHistory("chat", node);
            if (h.kind !== "present") {
              throw new Error("Chat history disappeared");
            }
            const next = storeChatTurn(
              ctx.canvas.canvasId,
              node,
              h.record,
              {
                id: crypto.randomUUID(),
                role: "assistant",
                replyTo: turn.replyTo,
                createdAt: now,
                text: result.text,
                status: result.status,
                request: turn.facts,
                ...(result.usage ? { usage: result.usage } : {}),
              },
              now
            );
            const v = next?.versions[0];
            if (!(v && ctx.tx.appendChatVersion(node, v, now))) {
              throw new Error("Could not persist Chat reply");
            }
            outcome.reply = v.id;
          }
          edits.turns.finish(
            owner.personId,
            canvasId,
            node,
            id,
            providerOutcome === "interrupted" ||
              (result.status === "failed" && providerOutcome === "complete")
              ? "interrupted"
              : result.status === "failed"
                ? "failed"
                : "delivered"
          );
          access.store.writeManagement(
            owner,
            `${receipt}:end`,
            id,
            fingerprint,
            outcome,
            now
          );
        });
      };
      finish(prepared)
        .catch(() => {
          if (
            permitted(owner) &&
            !access.store.management(owner, `${receipt}:end`, id)
          ) {
            access.store.writeManagement(
              owner,
              `${receipt}:end`,
              id,
              fingerprint,
              {
                kind: "failed",
                message: prepared.replyTo,
                error: "Chat delivery failed",
              },
              Date.now()
            );
          }
        })
        .finally(async () => {
          await drained;
          edits.turns.finish(owner.personId, canvasId, node, id, "interrupted");
          active.delete(key);
        });
      return claim.outcome;
    },
  };
}
