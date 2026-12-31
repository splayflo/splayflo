import {
  hasLedgerEntries,
  isCanvasId,
  isSameJson,
  sharedCanvasRevision,
} from "@splayflo/sync";
import * as Y from "@splayflo/sync/document";
import { hasGenerationGuard } from "@splayflo/wire";
import { and, asc, eq, gt, lte } from "drizzle-orm";
import { mediaFiles } from "@/core/db/schema";
import { isRecord } from "@/types/typeguards";
import { agentNodeMedia } from "./agentNodeMedia";
import {
  agentChatBlocks,
  createAgentOutputs,
  selectedAgentOutputs,
} from "./agentOutput";
import { agentSelectChoices } from "./agentSelectChoices";
import { createAgentChatTools } from "./createAgentChatTools";
import { createAgentClipboardTools } from "./createAgentClipboardTools";
import { createAgentGenerationTools } from "./createAgentGenerationTools";
import { createAgentGraphTools } from "./createAgentGraphTools";
import { createAgentMediaTools } from "./createAgentMediaTools";
import type { AgentPageReference } from "./createAgentReferences";
import {
  type AgentToolDeps,
  binding,
  createAgentToolContext,
  matches,
  unavailable,
} from "./createAgentToolContext";
import { exportAgentCanvas } from "./exportAgentCanvas";
import { agentCards, cardDefaults, cardSettings } from "./graph/agentCatalog";
import { dataOf } from "./graph/graphState";
import { inspectAgentGraph } from "./graph/inspectAgentGraph";
import { nameAgentCopies } from "./graph/nameAgentCopies";
import type { AgentGraphOperation, AgentText } from "./graph/types";
import { importAgentCanvas } from "./importAgentCanvas";
import { loadAgentPreview } from "./loadAgentPreview";
import { selectedAgentImage } from "./selectedAgentImage";
import type { AgentActor, AgentCanvasRead } from "./types";

export const AGENT_INSPECTION_LIMITS = {
  overview: 12,
  graphPage: 24,
  focusPage: 4,
  maxFocus: 24,
  feedPage: 40,
  labelCharacters: 160,
  searchCharacters: 512,
  searchPage: 20,
  markdownCharacters: 12_000,
};

const CANVAS_PATH = /^\/flow\/([^/]+)\/?$/u;
const previewUnavailable = () => ({
  kind: "refused" as const,
  code: "preview_unavailable",
});
const restart = () => ({
  kind: "refused" as const,
  code: "restart_inspection",
});

function canvasIdFromUrl(input: string, origin: string): string | null {
  try {
    const url = new URL(input);
    const encoded = CANVAS_PATH.exec(url.pathname)?.[1];
    if (
      url.origin !== origin ||
      url.username ||
      url.password ||
      encoded === undefined
    ) {
      return null;
    }
    const id = decodeURIComponent(encoded);
    return isCanvasId(id) ? id : null;
  } catch {
    return null;
  }
}

function allowedText(text: AgentText): AgentText {
  return "markdown" in text &&
    text.markdown.length > AGENT_INSPECTION_LIMITS.markdownCharacters
    ? { unavailable: "The selected text exceeds the shared preview limit." }
    : text;
}

/** Canvas tools use one committed grant snapshot per response. Preview rechecks at release. */
export function createAgentTools(deps: AgentToolDeps) {
  const context = createAgentToolContext(deps);
  const {
    db,
    access,
    edits,
    refs,
    feed,
    origin,
    visible,
    latest,
    holds,
    readCanvas,
    authorized,
  } = context;
  const preview = deps.preview ?? loadAgentPreview;
  const boundedLabel = (label: string) =>
    label.slice(0, AGENT_INSPECTION_LIMITS.labelCharacters);
  const displayTitle = (title: string) => {
    const limit = AGENT_INSPECTION_LIMITS.labelCharacters;
    const tail = Math.floor(limit / 2);
    return title.length <= limit
      ? title
      : `${title.slice(0, limit - tail - 1)}…${title.slice(-tail)}`;
  };
  const readGraph = (context: AgentCanvasRead, focus: ReadonlySet<string>) =>
    inspectAgentGraph({
      doc: context.graph.doc,
      extended: context.connection.canvasOperations,
      readOutput: context.connection.canvasOperations
        ? createAgentOutputs(context)
        : undefined,
      readTextHistory: (id) => context.tx.readHistory("text", id),
      focus,
    });

  function pageResult(
    page: AgentPageReference,
    size: number,
    hasMore: boolean
  ) {
    return hasMore
      ? { page: refs.seal({ ...page, offset: page.offset + size }) }
      : {
          cursor: refs.seal({
            ...page,
            kind: "cursor",
            sequence: page.through,
          }),
        };
  }

  return {
    ...createAgentMediaTools(context),
    ...createAgentGraphTools(context),
    ...createAgentClipboardTools(context),
    ...createAgentChatTools(context),
    ...createAgentGenerationTools(context),
    permissions: access.permissions,
    importCanvas(
      actor: AgentActor,
      canvas: string,
      requestId: string,
      manifest: unknown,
      uploads: Record<string, string>
    ) {
      return (
        authorized(actor, canvas, "edit", (ctx) => {
          const key = `import:${actor.connectionId}:${ctx.canvas.canvasId}`;
          const fingerprint = sharedCanvasRevision([
            ctx.canvas.sharingRevision,
            manifest,
            uploads,
          ]);
          const prior = access.store.management(actor, key, requestId);
          if (prior) {
            return prior.fingerprint === fingerprint
              ? prior.outcome
              : { kind: "refused", code: "request_reused" };
          }
          const result = importAgentCanvas(ctx, manifest, uploads, (token) => {
            const file = refs.open(token);
            return file?.kind === "upload" &&
              matches(binding(ctx), file) &&
              typeof file.media.assetId === "string" &&
              holds(actor.personId, file.media.assetId)
              ? file.media
              : null;
          });
          if (result.kind === "imported") {
            access.store.writeManagement(
              actor,
              key,
              requestId,
              fingerprint,
              result,
              Date.now()
            );
          }
          return result;
        }) ?? unavailable()
      );
    },
    exportCanvas(actor: AgentActor, canvas: string) {
      return (
        authorized(actor, canvas, "view", (ctx) => {
          const saved = ctx.tx.readManifest();
          if (!saved) {
            return { kind: "refused", code: "incomplete_sync" };
          }
          const manifest = exportAgentCanvas(ctx, origin, (id) =>
            holds(actor.personId, id)
              ? db
                  .select()
                  .from(mediaFiles)
                  .where(eq(mediaFiles.hash, id))
                  .get()
              : undefined
          );
          if (JSON.stringify(manifest).length > 4 * 1024 * 1024) {
            return { kind: "refused", code: "size_limit" };
          }
          const revision = sharedCanvasRevision(saved);
          return {
            kind: "export",
            manifest,
            files: manifest.media.map((f) => ({
              name: f.file,
              reference: refs.seal({
                ...binding(ctx),
                kind: "file",
                hash: f.assetId,
                revision,
              }),
            })),
          };
        }) ?? unavailable()
      );
    },
    duplicate(
      actor: AgentActor,
      canvas: string,
      title: string,
      requestId: string
    ) {
      const result = authorized(actor, canvas, "edit", (ctx) => {
        if (!access.editEnabled) {
          return unavailable();
        }
        const key = `copy:${actor.connectionId}`;
        const fingerprint = sharedCanvasRevision([
          ctx.canvas.canvasId,
          ctx.canvas.sharingRevision,
          title,
        ]);
        const prior = access.store.management(actor, key, requestId);
        if (prior) {
          return prior.fingerprint === fingerprint &&
            typeof prior.outcome === "string"
            ? prior.outcome
            : { kind: "refused", code: "request_reused" };
        }
        if (!ctx.tx.readManifest()) {
          return { kind: "refused", code: "incomplete_canvas" };
        }
        const id = crypto.randomUUID(),
          at = Date.now();
        if (!ctx.tx.duplicateTo(id, title, at, nameAgentCopies)) {
          throw new Error("Could not copy canvas");
        }
        access.store.registerNewCanvas({ ...actor, canvasId: id });
        access.store.writeManagement(
          actor,
          key,
          requestId,
          fingerprint,
          id,
          at
        );
        return id;
      });
      return typeof result === "string"
        ? this.open(actor, new URL(`/flow/${result}`, origin).href)
        : (result ?? unavailable());
    },
    deleted(actor: AgentActor, id?: string) {
      const result = access.deleted(actor, id);
      return "canvasId" in result && typeof result.canvasId === "string"
        ? {
            ...result,
            url: new URL(`/flow/${encodeURIComponent(result.canvasId)}`, origin)
              .href,
          }
        : result;
    },
    versions(
      actor: AgentActor,
      canvas: string,
      restore?: {
        versionId: string;
        side: "before" | "copy";
        audienceRevision: number;
      }
    ) {
      if (!restore) {
        return (
          authorized(actor, canvas, "view", (ctx) =>
            access.versionList(actor, ctx)
          ) ?? unavailable()
        );
      }
      const scope = authorized(actor, canvas, "edit", binding);
      return scope
        ? access.restoreVersion(
            actor,
            scope.canvasId,
            scope.sharingRevision,
            restore.versionId,
            restore.side,
            restore.audienceRevision
          )
        : unavailable();
    },
    catalog(actor: AgentActor, canvas: string, kind?: string) {
      return (
        authorized(actor, canvas, "view", () => ({
          kind: "catalog",
          nodes: [...agentCards.values()]
            .filter((c) => !kind || c.kind === kind)
            .map((c) => {
              const state = cardDefaults(c);
              return kind
                ? {
                    kind: c.kind,
                    title: c.title,
                    inputs: c.inputs,
                    outputs: c.outputs,
                    settings: cardSettings(c),
                    ...(c.kind === "select"
                      ? {
                          authoring:
                            "Inspect the Select card after connecting its input. Pass an ordered array of pickChoices keys as settings.picks.",
                        }
                      : c.kind === "editVideo"
                        ? {
                            authoring:
                              "Set edits keyed by clip. In editAudio use {upload: handle} for soundtrack or effect media; include cue timing and fades.",
                          }
                        : c.kind === "replace"
                          ? {
                              authoring:
                                "Set setup.source to {upload: handle}, and supply the native regions and pairs together.",
                            }
                          : c.kind === "compose"
                            ? {
                                authoring:
                                  "Set frame, background, marks, tagsShown and sceneNote. Set per-wire layer placement with edit_selection compose_layer.",
                              }
                            : {}),
                    defaults: Object.fromEntries(
                      cardSettings(c).map((k) => [k, state[k]])
                    ),
                    fragments: c.fragments,
                  }
                : { kind: c.kind, title: c.title };
            }),
        })) ?? unavailable()
      );
    },
    create(actor: AgentActor, title: string, requestId: string) {
      const id = access.createCanvas(actor, title, requestId);
      if (typeof id !== "string") {
        return id;
      }
      return this.open(
        actor,
        new URL(`/flow/${encodeURIComponent(id)}`, origin).href
      );
    },
    manage(
      actor: AgentActor,
      canvas: string,
      action: "rename" | "delete",
      expectedTitle: string,
      titleOrRevision: string
    ) {
      return (
        authorized(actor, canvas, "edit", (context) => {
          if (
            context.graph.title !== expectedTitle ||
            (action === "delete" &&
              sharedCanvasRevision(context.tx.readManifest()) !==
                titleOrRevision)
          ) {
            return { kind: "refused", code: "conflict" };
          }
          if (action === "delete") {
            // External publication and active jobs have dedicated takedown/recovery paths.
            for (const node of context.graph.doc.getMap("nodes").values()) {
              const page =
                node instanceof Y.Map ? dataOf(node)?.get("page") : null;
              if (
                node instanceof Y.Map &&
                ((node.get("type") === "webPage" &&
                  page != null &&
                  (!isRecord(page) || page.live !== null)) ||
                  hasLedgerEntries(
                    dataOf(node)?.toJSON() ?? {},
                    hasGenerationGuard
                  ))
              ) {
                return { kind: "refused", code: "requires_editor" };
              }
            }
            if (
              edits.busy(actor.personId, context.canvas.canvasId, context.tx)
            ) {
              return { kind: "refused", code: "node_busy" };
            }
          }
          const ok =
            action === "rename"
              ? context.tx.renameCanvas(titleOrRevision, Date.now())
              : action === "delete" && context.tx.deleteCanvas();
          return ok
            ? { kind: "saved" }
            : { kind: "refused", code: "unavailable" };
        }) ?? unavailable()
      );
    },
    find(
      actor: AgentActor,
      query: string,
      page?: { offset: number; revision: string }
    ) {
      const directory = access.sharedListings(actor);
      if (directory === null) {
        return unavailable();
      }
      const { entries, libraryAccess } = directory;
      const accessScope = libraryAccess ? "library" : "selected_canvases";
      const fold = (text: string) =>
        text.normalize("NFKC").trim().replace(/\s+/gu, " ").toLowerCase();
      const needle = fold(query);
      const matches = entries
        .flatMap((entry) => {
          const title = fold(entry.title);
          return title.includes(needle)
            ? [{ ...entry, exact: needle.length > 0 && title === needle }]
            : [];
        })
        .sort(
          (a, b) =>
            Number(b.exact) - Number(a.exact) ||
            (b.editedAt ?? -1) - (a.editedAt ?? -1) ||
            a.canvasId.localeCompare(b.canvasId)
        );
      const offset = page?.offset ?? 0;
      const end = offset + AGENT_INSPECTION_LIMITS.searchPage;
      // Check the order of the current matches before resuming. Revocations,
      // renames and edits can otherwise move an unseen canvas past the offset.
      const revision =
        page || end < matches.length
          ? sharedCanvasRevision([
              actor.storeId,
              actor.connectionId,
              accessScope,
              needle,
              matches.map((m) => m.canvasId),
            ])
          : null;
      if (page && page.revision !== revision) {
        return { kind: "refused", code: "restart_search" } as const;
      }
      return {
        kind: "canvases" as const,
        accessScope,
        ...(libraryAccess
          ? {}
          : {
              manageConnectionUrl: new URL(
                `/flow?agentConnection=${encodeURIComponent(actor.connectionId)}`,
                origin
              ).href,
            }),
        total: matches.length,
        matches: matches
          .slice(offset, end)
          .map(
            ({
              canvasId,
              grantId,
              sharingRevision,
              title,
              role,
              editedAt,
              exact,
            }) => ({
              title: displayTitle(title),
              role,
              editedAt,
              exact,
              canvas: refs.seal({
                kind: "discovery",
                titleRevision: sharedCanvasRevision(title),
                connectionId: actor.connectionId,
                storeId: actor.storeId,
                canvasId,
                grantId,
                sharingRevision,
              }),
            })
          ),
        nextPage:
          revision !== null && end < matches.length
            ? { offset: end, revision }
            : null,
      };
    },
    open(actor: AgentActor, target: string | { canvas: string }) {
      const previous =
        typeof target === "string" ? null : refs.open(target.canvas);
      if (
        typeof target !== "string" &&
        (previous?.kind !== "discovery" ||
          previous.connectionId !== actor.connectionId ||
          previous.storeId !== actor.storeId)
      ) {
        return unavailable();
      }
      const canvasId =
        typeof target === "string"
          ? canvasIdFromUrl(target, origin)
          : (previous?.canvasId ?? null);
      if (canvasId === null) {
        return unavailable();
      }
      return (
        access.withAuthority(
          actor,
          canvasId,
          { grantId: previous?.grantId },
          (context) => {
            const { graph, grant, canvas } = context;
            const target = binding(context);
            if (
              previous?.kind === "discovery" &&
              (!matches(previous, target) ||
                previous.titleRevision !== sharedCanvasRevision(graph.title))
            ) {
              return unavailable();
            }
            const { nodes, edges } = readGraph(context, new Set());
            const identities = new Map(
              nodes.map((node) => [node.id, node.incarnation])
            );
            return {
              kind: "canvas",
              canvas: refs.seal(target),
              sharingRevision: canvas.sharingRevision,
              title: displayTitle(graph.title),
              url: new URL(`/flow/${encodeURIComponent(canvasId)}`, origin)
                .href,
              role: grant.role,
              ...(context.connection.libraryAccess &&
              canvas.eligibility !== "eligible"
                ? { editUnavailable: "baseline_required" }
                : {}),
              capabilities:
                grant.role === "edit" && access.editEnabled
                  ? [
                      "inspect_canvas",
                      "read_preview",
                      "create_node",
                      ...(context.connection.canvasOperations
                        ? [
                            "configure_node",
                            "duplicate_canvas",
                            "export_canvas",
                            "import_canvas",
                            "edit_selection",
                            "clipboard",
                            "edit_note",
                            "model_catalog",
                            "upload_media",
                            "upload_part",
                            "read_media",
                            "node_catalog",
                            "manage_canvas",
                            "node_history",
                            "canvas_versions",
                            ...(context.connection.execution
                              ? ["generation", "chat"]
                              : []),
                          ]
                        : []),
                      "set_prompt",
                      "connect",
                      "disconnect",
                    ]
                  : [
                      "inspect_canvas",
                      "read_preview",
                      ...(context.connection.canvasOperations
                        ? [
                            "read_media",
                            "node_catalog",
                            "node_history",
                            "export_canvas",
                            "clipboard",
                            "model_catalog",
                            "canvas_versions",
                          ]
                        : []),
                    ],
              selection: grant.selection.flatMap(({ nodeId, incarnation }) =>
                isSameJson(identities.get(nodeId), incarnation)
                  ? [{ nodeId, incarnation }]
                  : []
              ),
              graph: {
                counts: { nodes: nodes.length, edges: edges.length },
                nodes: nodes
                  .slice(0, AGENT_INSPECTION_LIMITS.overview)
                  .map((node) => ({
                    ...node,
                    ...(context.connection.canvasOperations
                      ? { media: agentNodeMedia(context, node.id) }
                      : {}),
                    label: boundedLabel(node.label),
                  })),
                edges: edges.slice(0, AGENT_INSPECTION_LIMITS.overview),
                more:
                  Math.max(nodes.length, edges.length) >
                  AGENT_INSPECTION_LIMITS.overview,
              },
              cursor: refs.seal({
                ...target,
                kind: "cursor",
                sequence: latest(context),
              }),
            };
          }
        )?.value ?? unavailable()
      );
    },
    inspect(
      actor: AgentActor,
      input: {
        canvas: string;
        focus?: readonly string[];
        page?: string;
        since?: string;
      }
    ) {
      const canvas = readCanvas(actor, input.canvas);
      if (canvas === null) {
        return unavailable();
      }
      return (
        access.withAuthority(
          actor,
          canvas.canvasId,
          { grantId: canvas.grantId },
          (context) => {
            const target = binding(context);
            if (!matches(canvas, target)) {
              return restart();
            }
            const focus = [...new Set(input.focus ?? [])].sort();
            if (focus.length > AGENT_INSPECTION_LIMITS.maxFocus) {
              return { kind: "refused", code: "size_limit" };
            }
            const query = sharedCanvasRevision(focus);
            const through = latest(context);
            let current: AgentPageReference = {
              ...target,
              kind: "page",
              query,
              through,
              from: null,
              offset: 0,
            };
            if (input.page !== undefined) {
              const page = refs.open(input.page);
              if (
                input.since !== undefined ||
                page?.kind !== "page" ||
                !matches(target, page) ||
                (page.query !== query && focus.length > 0) ||
                (page.from === null &&
                  (page.through !== through || page.query !== query)) ||
                page.through > through
              ) {
                return restart();
              }
              current = page;
            } else if (input.since !== undefined) {
              const since = refs.open(input.since);
              if (
                focus.length > 0 ||
                since?.kind !== "cursor" ||
                !matches(target, since) ||
                since.sequence > through
              ) {
                return restart();
              }
              current = { ...current, from: since.sequence };
            }
            if (current.from !== null) {
              const max = AGENT_INSPECTION_LIMITS.feedPage;
              const changes = db
                .select({
                  effect: feed.effect,
                  changeId: feed.changeId,
                  at: feed.recordedAt,
                })
                .from(feed)
                .where(
                  and(
                    visible(context),
                    gt(feed.sequence, current.from),
                    lte(feed.sequence, current.through)
                  )
                )
                .orderBy(asc(feed.sequence))
                .limit(max + 1)
                .offset(current.offset)
                .all();
              return {
                kind: "changes",
                sharingRevision: target.sharingRevision,
                changes: changes.slice(0, max),
                ...pageResult(current, max, changes.length > max),
              };
            }
            const graph = readGraph(context, new Set(focus));
            if (focus.length > 0) {
              const max = AGENT_INSPECTION_LIMITS.focusPage;
              const details = graph.details
                .slice(current.offset, current.offset + max)
                .map((node) => {
                  const image = selectedAgentImage(context, node.id);
                  return {
                    ...node,
                    ...(context.connection.canvasOperations &&
                    node.kind === "select"
                      ? {
                          pickChoices: agentSelectChoices(context, node.id).map(
                            (p) => ({
                              key: p.socketKey,
                              version: p.item.versionId,
                              name: p.item.payload.name,
                            })
                          ),
                        }
                      : {}),
                    ...(context.connection.canvasOperations &&
                    (node.kind === "chat" || node.kind === "select")
                      ? {
                          outputs: [
                            ...node.outputs,
                            ...(node.kind === "chat"
                              ? agentChatBlocks(context, node.id)
                              : selectedAgentOutputs(context, node.id)
                            ).map(({ handle, label, datatype }) => ({
                              handle,
                              label,
                              datatype,
                              editable: true,
                            })),
                          ],
                        }
                      : {}),
                    ...(context.connection.canvasOperations
                      ? { media: agentNodeMedia(context, node.id) }
                      : {}),
                    label: boundedLabel(node.label),
                    note:
                      node.note === undefined
                        ? undefined
                        : {
                            ...allowedText(node.note),
                            revision: node.note.revision,
                          },
                    prompts: node.prompts.map((prompt) => ({
                      ...prompt,
                      local: allowedText(prompt.local),
                      effective: allowedText(prompt.effective),
                    })),
                    preview:
                      image === null ||
                      !holds(context.canvas.personId, image.assetId)
                        ? undefined
                        : refs.seal({ ...target, ...image, kind: "preview" }),
                  };
                });
              return {
                kind: "details",
                sharingRevision: target.sharingRevision,
                nodes: details,
                ...pageResult(
                  current,
                  max,
                  graph.details.length > current.offset + max
                ),
              };
            }
            const max = AGENT_INSPECTION_LIMITS.graphPage;
            return {
              kind: "graph",
              ...(context.connection.canvasOperations
                ? { revision: sharedCanvasRevision(context.tx.readManifest()) }
                : {}),
              sharingRevision: target.sharingRevision,
              title: displayTitle(context.graph.title),
              nodes: graph.nodes
                .slice(current.offset, current.offset + max)
                .map((node) => ({ ...node, label: boundedLabel(node.label) })),
              edges: graph.edges
                .slice(current.offset, current.offset + max)
                .map((e) => {
                  if (!context.connection.canvasOperations) {
                    return e;
                  }
                  const d = context.graph.doc
                    .getMap<Y.Map<unknown>>("edges")
                    .get(e.id)
                    ?.get("data");
                  return d instanceof Y.Map
                    ? {
                        ...e,
                        role: d.get("llmInputIntent"),
                        wireBands: d.get("wireBands"),
                        composeLayer: d.get("composeLayer"),
                      }
                    : e;
                }),
              ...pageResult(
                current,
                max,
                Math.max(graph.nodes.length, graph.edges.length) >
                  current.offset + max
              ),
            };
          }
        )?.value ?? unavailable()
      );
    },
    async readPreview(
      actor: AgentActor,
      input: { canvas: string; preview: string }
    ) {
      const canvas = readCanvas(actor, input.canvas);
      const token = refs.open(input.preview);
      if (
        canvas === null ||
        token?.kind !== "preview" ||
        !matches(canvas, token)
      ) {
        return unavailable();
      }
      const check = () =>
        access.withAuthority(
          actor,
          canvas.canvasId,
          { grantId: canvas.grantId },
          (context) => {
            const current = selectedAgentImage(context, token.nodeId);
            return (
              matches(binding(context), token) &&
              current !== null &&
              isSameJson(current.incarnation, token.incarnation) &&
              current.assetId === token.assetId &&
              current.versionId === token.versionId &&
              holds(context.canvas.personId, token.assetId)
            );
          }
        )?.value ?? null;
      const before = check();
      if (before !== true) {
        return before === null ? unavailable() : previewUnavailable();
      }
      const image = await preview(deps.media, token.assetId);
      const after = check();
      if (after !== true) {
        return after === null ? unavailable() : previewUnavailable();
      }
      return image === null
        ? previewUnavailable()
        : { kind: "image", ...image };
    },
    apply(
      actor: AgentActor,
      input: {
        canvas: string;
        sharingRevision: number;
        requestId: string;
        operations: readonly AgentGraphOperation[];
      }
    ) {
      const canvas = readCanvas(actor, input.canvas);
      if (canvas === null) {
        return unavailable();
      }
      return edits.apply(
        actor,
        canvas.canvasId,
        canvas.grantId,
        input,
        canvas.sharingRevision,
        (token) => {
          const file = refs.open(token);
          return file?.kind === "upload" &&
            matches(canvas, file) &&
            typeof file.media.assetId === "string" &&
            holds(actor.personId, file.media.assetId)
            ? file.media
            : null;
        }
      );
    },
  };
}
