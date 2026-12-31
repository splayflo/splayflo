import type { AgentToolName } from "./agentToolDefinitions";
import {
  AGENT_INSPECTION_LIMITS,
  type createAgentTools,
} from "./createAgentTools";
import { isAgentGraphOperation } from "./graph/agentGraphValidation";
import { AGENT_GRAPH_LIMITS } from "./graph/graphLimits";
import type { AgentActor } from "./types";

type ToolReply =
  | {
      content: { type: "text"; text: string }[];
      structuredContent: Record<string, unknown>;
      isError?: boolean;
    }
  | {
      content: (
        | { type: "image"; data: string; mimeType: string }
        | { type: "text"; text: string }
      )[];
      structuredContent: { width: number; height: number };
    };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function bounded(value: unknown, limit: number): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= limit;
}

function valueReply(value: unknown): ToolReply {
  const result = isRecord(value)
    ? value
    : { kind: "refused", code: "unavailable" };
  if (
    result.kind === "image" &&
    typeof result.data === "string" &&
    typeof result.mimeType === "string" &&
    typeof result.width === "number" &&
    typeof result.height === "number"
  ) {
    return {
      content: [
        { type: "image", data: result.data, mimeType: result.mimeType },
        { type: "text", text: `${result.width} × ${result.height}` },
      ],
      structuredContent: { width: result.width, height: result.height },
    };
  }
  return {
    content: [{ type: "text", text: JSON.stringify(result) }],
    structuredContent: result,
    ...(result.kind === "refused" ? { isError: true } : {}),
  };
}

/** Authorizes via the supplied delegated actor before invoking a typed operation. */
export async function callAgentTool(
  tools: ReturnType<typeof createAgentTools>,
  actor: AgentActor,
  name: AgentToolName,
  input: unknown
): Promise<ToolReply> {
  const invalid = () =>
    valueReply({ kind: "refused", code: "invalid_arguments" });
  const args = name === "find_canvases" && input === undefined ? {} : input;
  if (!isRecord(args)) {
    return invalid();
  }
  if (name === "find_canvases") {
    const { query, page } = args;
    if (
      (query !== undefined &&
        !(
          bounded(query, AGENT_INSPECTION_LIMITS.searchCharacters) &&
          query.trim()
        )) ||
      Object.keys(args).some((key) => key !== "query" && key !== "page")
    ) {
      return invalid();
    }
    if (page === undefined) {
      return valueReply(tools.find(actor, query ?? ""));
    }
    if (
      !isRecord(page) ||
      Object.keys(page).length !== 2 ||
      typeof page.offset !== "number" ||
      !Number.isSafeInteger(page.offset) ||
      page.offset < 1 ||
      typeof page.revision !== "string" ||
      !/^[A-Za-z0-9_-]{43}$/u.test(page.revision)
    ) {
      return invalid();
    }
    return valueReply(
      tools.find(actor, query ?? "", {
        offset: page.offset,
        revision: page.revision,
      })
    );
  }
  if (name === "open_canvas") {
    if (Object.keys(args).length !== 1) {
      return invalid();
    }
    if (bounded(args.canvas, 4096)) {
      return valueReply(tools.open(actor, { canvas: args.canvas }));
    }
    return bounded(args.url, 2048)
      ? valueReply(tools.open(actor, args.url))
      : invalid();
  }
  if (name === "create_canvas") {
    return bounded(args.title, 160) &&
      args.title.trim() &&
      bounded(args.requestId, 128)
      ? valueReply(tools.create(actor, args.title, args.requestId))
      : invalid();
  }
  if (name === "deleted_canvases") {
    return args.canvasId === undefined || bounded(args.canvasId, 512)
      ? valueReply(tools.deleted(actor, args.canvasId))
      : invalid();
  }
  const { canvas } = args;
  if (!bounded(canvas, 4096)) {
    return invalid();
  }
  if (name === "import_canvas") {
    if (
      !(
        bounded(args.requestId, 128) &&
        isRecord(args.manifest) &&
        isRecord(args.uploads)
      ) ||
      JSON.stringify(args.manifest).length > 4 * 1024 * 1024
    ) {
      return invalid();
    }
    const entries: [string, string][] = [];
    for (const [key, handle] of Object.entries(args.uploads)) {
      if (!(/^[a-f0-9]{64}$/u.test(key) && bounded(handle, 4096))) {
        return invalid();
      }
      entries.push([key, handle]);
    }
    return valueReply(
      tools.importCanvas(
        actor,
        canvas,
        args.requestId,
        args.manifest,
        Object.fromEntries(entries)
      )
    );
  }
  if (name === "export_canvas") {
    return valueReply(tools.exportCanvas(actor, canvas));
  }
  if (name === "duplicate_canvas") {
    return bounded(args.title, 160) &&
      args.title.trim() &&
      bounded(args.requestId, 128)
      ? valueReply(tools.duplicate(actor, canvas, args.title, args.requestId))
      : invalid();
  }
  if (name === "canvas_versions") {
    const restore = args.restore;
    if (restore === undefined) {
      return valueReply(tools.versions(actor, canvas));
    }
    if (
      !(isRecord(restore) && bounded(restore.versionId, 512)) ||
      (restore.side !== "before" && restore.side !== "copy") ||
      typeof restore.audienceRevision !== "number" ||
      !Number.isSafeInteger(restore.audienceRevision)
    ) {
      return invalid();
    }
    return valueReply(
      tools.versions(actor, canvas, {
        versionId: restore.versionId,
        side: restore.side,
        audienceRevision: restore.audienceRevision,
      })
    );
  }
  if (name === "chat") {
    const { action, node, mode, text, retry, plan, turn, reply } = args;
    if (action === "acknowledge_reply") {
      if (
        !(
          bounded(node, 512) &&
          bounded(retry, 512) &&
          bounded(turn, 512) &&
          bounded(reply, 512)
        ) ||
        mode !== undefined ||
        text !== undefined ||
        plan !== undefined
      ) {
        return invalid();
      }
      return valueReply(
        tools.acknowledgeChatReply(actor, canvas, node, retry, turn, reply)
      );
    }
    if (turn !== undefined || reply !== undefined) {
      return invalid();
    }
    if (
      !(
        bounded(node, 512) &&
        (action === "prepare" ||
          action === "send" ||
          action === "status" ||
          action === "stop")
      ) ||
      (action === "prepare" || action === "send"
        ? !(mode === "mock" || mode === "billable") ||
          (retry !== undefined &&
            (!bounded(retry, 512) || text !== undefined)) ||
          (text !== undefined &&
            (typeof text !== "string" || text.length > 12_000))
        : mode !== undefined || text !== undefined || retry !== undefined) ||
      (action === "prepare" ? plan !== undefined : !bounded(plan, 4096))
    ) {
      return invalid();
    }
    return valueReply(
      await tools.chat(
        actor,
        canvas,
        node,
        action,
        mode === "mock",
        typeof text === "string" ? text : "",
        typeof retry === "string" ? retry : undefined,
        typeof plan === "string" ? plan : undefined
      )
    );
  }
  if (name === "generation") {
    const { node, action, mode, plan, batchId, runId, commandId } = args;
    const s = args.sequence;
    const sequence =
      isRecord(s) && s.recipe === "missing" && s.key === undefined
        ? { recipe: "missing" as const }
        : isRecord(s) && s.recipe === "current" && bounded(s.key, 4096)
          ? { recipe: "current" as const, key: s.key }
          : undefined;
    if (
      s !== undefined &&
      (!sequence ||
        args.preparedInput !== undefined ||
        (action !== "prepare" && action !== "run"))
    ) {
      return invalid();
    }
    if (
      !bounded(node, 512) ||
      (action !== "status" &&
        action !== "prepare" &&
        action !== "run" &&
        action !== "stop" &&
        action !== "check" &&
        action !== "retry-result" &&
        action !== "dismiss")
    ) {
      return invalid();
    }
    if ((action === "prepare" || action === "run") && mode === undefined) {
      return invalid();
    }
    if (
      (mode !== undefined && mode !== "mock" && mode !== "billable") ||
      (plan !== undefined && !bounded(plan, 4096)) ||
      (batchId !== undefined && !bounded(batchId, 128)) ||
      (runId !== undefined && !bounded(runId, 128)) ||
      (commandId !== undefined && !bounded(commandId, 128))
    ) {
      return invalid();
    }
    return valueReply(
      await tools.generation(
        actor,
        canvas,
        node,
        action,
        mode,
        plan,
        batchId,
        runId,
        commandId,
        args.preparedInput,
        sequence
      )
    );
  }
  if (name === "model_catalog") {
    const { modality, mode, model } = args;
    if (
      (modality !== "text" &&
        modality !== "image" &&
        modality !== "video" &&
        modality !== "audio" &&
        modality !== "model") ||
      (mode !== "mock" && mode !== "billable") ||
      (model !== undefined && !bounded(model, 512))
    ) {
      return invalid();
    }
    return valueReply(
      await tools.modelCatalog(actor, canvas, modality, mode === "mock", model)
    );
  }
  if (name === "node_catalog") {
    return args.kind === undefined || bounded(args.kind, 128)
      ? valueReply(tools.catalog(actor, canvas, args.kind))
      : invalid();
  }
  if (name === "manage_canvas") {
    if (!bounded(args.expectedTitle, 512)) {
      return invalid();
    }
    if (args.action === "delete") {
      return bounded(args.revision, 43)
        ? valueReply(
            tools.manage(
              actor,
              canvas,
              "delete",
              args.expectedTitle,
              args.revision
            )
          )
        : invalid();
    }
    return args.action === "rename" &&
      bounded(args.title, 160) &&
      args.title.trim()
      ? valueReply(
          tools.manage(actor, canvas, "rename", args.expectedTitle, args.title)
        )
      : invalid();
  }
  if (name === "upload_part") {
    const { action, id, name: file, kind, size, hash, offset, data } = args;
    if (
      action === "start" &&
      bounded(file, 200) &&
      (kind === "image" ||
        kind === "video" ||
        kind === "audio" ||
        kind === "model") &&
      typeof size === "number" &&
      Number.isSafeInteger(size) &&
      typeof hash === "string" &&
      /^[a-f0-9]{64}$/.test(hash)
    ) {
      return valueReply(
        await tools.uploadPart(actor, canvas, {
          kind: "start",
          name: file,
          type: kind,
          size,
          hash,
        })
      );
    }
    if (!bounded(id, 128)) {
      return invalid();
    }
    if (
      action === "append" &&
      typeof offset === "number" &&
      Number.isSafeInteger(offset) &&
      offset >= 0 &&
      bounded(data, 1_398_104)
    ) {
      return valueReply(
        await tools.uploadPart(actor, canvas, {
          kind: "append",
          offset,
          id,
          data,
        })
      );
    }
    if (action === "finish" || action === "cancel") {
      return valueReply(
        await tools.uploadPart(actor, canvas, { kind: action, id })
      );
    }
    return invalid();
  }
  if (name === "upload_media") {
    const { name: file, kind, data } = args;
    if (
      !(bounded(file, 200) && bounded(data, 16 * 1024 * 1024)) ||
      (kind !== "image" &&
        kind !== "audio" &&
        kind !== "video" &&
        kind !== "model")
    ) {
      return invalid();
    }
    return valueReply(await tools.upload(actor, canvas, file, kind, data));
  }
  if (name === "read_media") {
    const offset = args.offset ?? 0;
    if (
      bounded(args.file, 4096) &&
      args.node === undefined &&
      args.version === undefined &&
      typeof offset === "number" &&
      Number.isSafeInteger(offset) &&
      offset >= 0
    ) {
      return valueReply(
        await tools.exportFile(actor, canvas, args.file, offset)
      );
    }
    return args.file === undefined &&
      (args.version === undefined || bounded(args.version, 512)) &&
      bounded(args.node, 512) &&
      typeof offset === "number" &&
      Number.isSafeInteger(offset) &&
      offset >= 0
      ? valueReply(
          await tools.readMedia(actor, canvas, args.node, offset, args.version)
        )
      : invalid();
  }
  if (name === "clipboard") {
    const { action, revision, requestId, ids, clipboard, point } = args;
    if (
      !(
        (action === "copy" ||
          action === "cut" ||
          action === "paste" ||
          action === "duplicate") &&
        bounded(revision, 43) &&
        bounded(requestId, 128)
      ) ||
      (action === "paste"
        ? !bounded(clipboard, 4096) || ids !== undefined
        : !Array.isArray(ids) ||
          ids.length === 0 ||
          ids.length > 128 ||
          !ids.every((id) => bounded(id, 512)) ||
          clipboard !== undefined)
    ) {
      return invalid();
    }
    const p =
      isRecord(point) &&
      typeof point.x === "number" &&
      typeof point.y === "number" &&
      Number.isFinite(point.x) &&
      Number.isFinite(point.y) &&
      Math.max(Math.abs(point.x), Math.abs(point.y)) <=
        AGENT_GRAPH_LIMITS.position
        ? { x: point.x, y: point.y }
        : undefined;
    if (point !== undefined && !p) {
      return invalid();
    }
    return valueReply(
      tools.clipboard(
        actor,
        canvas,
        action,
        revision,
        requestId,
        Array.isArray(ids) ? ids : [],
        typeof clipboard === "string" ? clipboard : undefined,
        p
      )
    );
  }
  if (name === "edit_selection") {
    const { action, ids, revision, requestId, role } = args;
    if (
      (action !== "group" &&
        action !== "ungroup" &&
        action !== "delete" &&
        action !== "order_inputs" &&
        action !== "compose_layer" &&
        action !== "wire_role" &&
        action !== "cut_wires" &&
        action !== "tie_wires" &&
        action !== "move_tie" &&
        action !== "untie") ||
      !bounded(requestId, 128) ||
      !bounded(revision, 43) ||
      !Array.isArray(ids) ||
      ids.length === 0 ||
      ids.length > 128 ||
      !ids.every((id) => bounded(id, 512)) ||
      (role !== undefined && !bounded(role, 32))
    ) {
      return invalid();
    }
    const p = args.point;
    if (
      p !== undefined &&
      (!isRecord(p) ||
        typeof p.x !== "number" ||
        typeof p.y !== "number" ||
        !Number.isFinite(p.x) ||
        !Number.isFinite(p.y) ||
        Math.max(Math.abs(p.x), Math.abs(p.y)) > AGENT_GRAPH_LIMITS.position)
    ) {
      return invalid();
    }
    const point =
      isRecord(p) && typeof p.x === "number" && typeof p.y === "number"
        ? { x: p.x, y: p.y }
        : undefined;
    return valueReply(
      tools.selection(
        actor,
        canvas,
        action,
        ids,
        revision,
        requestId,
        role,
        point,
        args.layer
      )
    );
  }
  if (name === "edit_note") {
    if (!(bounded(args.node, 512) && bounded(args.revision, 43))) {
      return invalid();
    }
    if (args.fromChat !== undefined) {
      const choice = args.fromChat;
      if (
        args.append !== undefined ||
        args.remove !== undefined ||
        !isRecord(choice) ||
        !bounded(choice.handle, 512) ||
        (choice.action !== "place" && choice.action !== "update") ||
        (choice.action === "update" && !bounded(choice.noteRevision, 43))
      ) {
        return invalid();
      }
      return valueReply(
        tools.promptNote(
          actor,
          canvas,
          args.node,
          args.revision,
          choice.handle,
          choice.action,
          typeof choice.noteRevision === "string"
            ? choice.noteRevision
            : undefined
        )
      );
    }
    if (
      typeof args.append === "string" &&
      args.append.length <= AGENT_GRAPH_LIMITS.markdownCharacters &&
      args.remove === undefined
    ) {
      return valueReply(
        tools.editNote(actor, canvas, args.node, args.revision, {
          append: args.append,
        })
      );
    }
    return args.append === undefined && bounded(args.remove, 512)
      ? valueReply(
          tools.editNote(actor, canvas, args.node, args.revision, {
            remove: args.remove,
          })
        )
      : invalid();
  }
  if (name === "node_history") {
    const { node, kind, remove } = args;
    if (
      remove !== undefined &&
      (args.selection !== undefined || kind !== "llm")
    ) {
      return invalid();
    }
    const take = args.take;
    if (take !== undefined) {
      if (
        kind !== "llm" ||
        remove !== undefined ||
        args.selection !== undefined ||
        args.page !== undefined ||
        args.version !== undefined ||
        args.offset !== undefined ||
        !bounded(node, 512) ||
        !isRecord(take) ||
        !bounded(take.version, 512) ||
        !bounded(take.trackId, 512) ||
        !bounded(take.revision, 43) ||
        !bounded(take.takeRevision, 43)
      ) {
        return invalid();
      }
      return valueReply(
        tools.audioTake(
          actor,
          canvas,
          node,
          take.version,
          take.trackId,
          take.revision,
          take.takeRevision
        )
      );
    }
    const selection = remove ?? args.selection;
    if (
      !bounded(node, 512) ||
      (kind !== "llm" && kind !== "text" && kind !== "chat")
    ) {
      return invalid();
    }
    const { page, version, offset } = args;
    if (page !== undefined) {
      if (
        selection !== undefined ||
        version !== undefined ||
        offset !== undefined ||
        !isRecord(page) ||
        !bounded(page.revision, 43) ||
        typeof page.offset !== "number" ||
        !Number.isSafeInteger(page.offset) ||
        page.offset < 0
      ) {
        return invalid();
      }
      return valueReply(
        tools.history(actor, canvas, node, kind, undefined, {
          offset: page.offset,
          revision: page.revision,
        })
      );
    }
    if (version !== undefined) {
      if (
        selection !== undefined ||
        !bounded(version, 512) ||
        (offset !== undefined &&
          (typeof offset !== "number" ||
            !Number.isSafeInteger(offset) ||
            offset < 0))
      ) {
        return invalid();
      }
      return valueReply(
        tools.history(actor, canvas, node, kind, undefined, {
          version,
          offset: offset ?? 0,
        })
      );
    }
    if (offset !== undefined) {
      return invalid();
    }
    if (selection === undefined) {
      return valueReply(tools.history(actor, canvas, node, kind));
    }
    return isRecord(selection) &&
      bounded(selection.version, 512) &&
      bounded(selection.revision, 43)
      ? valueReply(
          tools.history(actor, canvas, node, kind, {
            version: selection.version,
            revision: selection.revision,
            remove: remove !== undefined,
          })
        )
      : invalid();
  }
  if (name === "read_preview") {
    return bounded(args.preview, 4096)
      ? valueReply(
          await tools.readPreview(actor, { canvas, preview: args.preview })
        )
      : invalid();
  }
  if (name === "inspect_canvas") {
    const { focus, page, since } = args;
    if (
      (focus !== undefined &&
        (!Array.isArray(focus) ||
          focus.length > AGENT_INSPECTION_LIMITS.maxFocus ||
          !focus.every((id: unknown) => bounded(id, 512)))) ||
      (page !== undefined && !bounded(page, 4096)) ||
      (since !== undefined && !bounded(since, 4096))
    ) {
      return invalid();
    }
    return valueReply(tools.inspect(actor, { canvas, focus, page, since }));
  }
  const { operations, requestId, sharingRevision } = args;
  if (
    !bounded(requestId, 128) ||
    typeof sharingRevision !== "number" ||
    !Number.isSafeInteger(sharingRevision) ||
    sharingRevision < 1 ||
    !Array.isArray(operations) ||
    operations.length === 0 ||
    operations.length > AGENT_GRAPH_LIMITS.operations ||
    !operations.every(isAgentGraphOperation)
  ) {
    return invalid();
  }
  return valueReply(
    tools.apply(actor, { canvas, requestId, sharingRevision, operations })
  );
}
