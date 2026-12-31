import {
  readComposeLayer,
  readKeyframeTime,
  readSavedSelectPicks,
} from "@splayflo/flow/headless";
import {
  collectMediaReferences,
  isCanvasId,
  RESTORE_KEPT_DATA_KEYS,
  type SyncHistoryRecord,
  sharedCanvasRevision,
} from "@splayflo/sync";
import * as Y from "@splayflo/sync/document";
import { isRecord } from "@/types/typeguards";
import { importOutputHistory } from "./agentImportHistory";
import { chatHistoryBlocks } from "./agentOutput";
import { AgentGraphEditError } from "./graph/AgentGraphEditError";
import { importedCardMedia } from "./graph/agentCardSetting";
import { agentCard, cardSettings } from "./graph/agentCatalog";
import { isAgentWireValue } from "./graph/agentWireFields";
import { wireRoles } from "./graph/editAgentSelection";
import { validWireBands } from "./graph/editAgentWireLayout";
import { nodesOf, wiresOf } from "./graph/graphState";
import { nameAgentCopies } from "./graph/nameAgentCopies";
import { stageAgentGraphEdits } from "./graph/stageAgentGraphEdits";
import type { AgentGraphOperation, StoredValue } from "./graph/types";
import type { AgentCanvasRead } from "./types";

const refused = (code: string, detail?: string) => ({
  kind: "refused",
  code,
  detail,
});
const safeId = (v: unknown): v is string =>
  typeof v === "string" && v.length > 0 && v.length <= 512 && isCanvasId(v);
function noteHistory(
  value: unknown,
  source: string,
  destination: string,
  nodeId: string
): SyncHistoryRecord | null {
  if (
    !isRecord(value) ||
    value.schemaVersion !== 1 ||
    value.canvasId !== source ||
    value.nodeId !== nodeId ||
    !Array.isArray(value.versions) ||
    value.versions.length > 50 ||
    typeof value.nextVersionNumber !== "number" ||
    !Number.isSafeInteger(value.nextVersionNumber) ||
    value.nextVersionNumber < 1 ||
    typeof value.updatedAt !== "number" ||
    value.updatedAt < 0
  ) {
    return null;
  }
  const records: SyncHistoryRecord["versions"] = [];
  let last = value.nextVersionNumber;
  const ids = new Set<string>();
  for (const v of value.versions) {
    if (
      !(isRecord(v) && safeId(v.id)) ||
      ids.has(v.id) ||
      typeof v.number !== "number" ||
      !Number.isSafeInteger(v.number) ||
      v.number < 1 ||
      v.number >= last ||
      typeof v.createdAt !== "number" ||
      v.createdAt < 0 ||
      typeof v.markdown !== "string" ||
      (v.parentVersionId !== null && !safeId(v.parentVersionId)) ||
      !isRecord(v.origin)
    ) {
      return null;
    }
    const o = v.origin;
    if (
      o.type !== "manual" &&
      !(o.type === "file" && typeof o.fileName === "string") &&
      !(
        o.type === "import" &&
        [
          "sourceNodeId",
          "sourceHandle",
          "sourceRevisionKey",
          "sourceLabel",
        ].every((k) => typeof o[k] === "string")
      )
    ) {
      return null;
    }
    ids.add(v.id);
    last = v.number;
    records.push({
      id: v.id,
      number: v.number,
      markdown: v.markdown,
      createdAt: v.createdAt,
      parentVersionId: v.parentVersionId,
      origin: o,
    });
  }
  const selected = value.selectedVersionId;
  if (
    records.length === 0
      ? selected !== null
      : typeof selected !== "string" || !ids.has(selected)
  ) {
    return null;
  }
  return {
    canvasId: destination,
    nodeId,
    schemaVersion: 1,
    updatedAt: value.updatedAt,
    nextVersionNumber: value.nextVersionNumber,
    selectedVersionId: typeof selected === "string" ? selected : null,
    versions: records,
  };
}

/** Ordinary export manifests enter through the same validated card operations as interactive edits. */
export function importAgentCanvas(
  ctx: AgentCanvasRead,
  value: unknown,
  uploads: Record<string, string>,
  resolve: (token: string) => unknown
) {
  if (
    !isRecord(value) ||
    value.format !== "muse-canvas-export/1" ||
    !safeId(value.canvasId) ||
    !isRecord(value.snapshot) ||
    !Array.isArray(value.snapshot.nodes) ||
    !Array.isArray(value.snapshot.edges)
  ) {
    return refused("invalid_manifest");
  }
  if (nodesOf(ctx.graph.doc).size || wiresOf(ctx.graph.doc).size) {
    return refused("destination_not_empty");
  }
  if (value.snapshot.nodes.length > 512 || value.snapshot.edges.length > 2048) {
    return refused("size_limit");
  }
  const cards = value.snapshot.nodes;
  const records: {
    kind: "chat" | "llm" | "text";
    history: SyncHistoryRecord;
  }[] = [];
  for (const [key, kind] of [
    ["llmHistories", "llm"],
    ["chatHistories", "chat"],
  ] as const) {
    const map = value[key];
    if (map === undefined) {
      continue;
    }
    if (!isRecord(map)) {
      return refused("invalid_history");
    }
    for (const [stored, raw] of Object.entries(map)) {
      if (
        !(isRecord(raw) && safeId(raw.nodeId)) ||
        stored !==
          `canvas:${encodeURIComponent(value.canvasId)}:node:${encodeURIComponent(raw.nodeId)}`
      ) {
        return refused("invalid_history");
      }
      const card = cards.find((n) => isRecord(n) && n.id === raw.nodeId);
      const h = importOutputHistory(
        kind,
        raw,
        value.canvasId,
        ctx.canvas.canvasId,
        card?.type
      );
      if (!h) {
        return refused("invalid_history");
      }
      for (const hash of collectMediaReferences(h)) {
        const t = uploads[hash],
          asset = typeof t === "string" ? resolve(t) : null;
        if (!isRecord(asset) || asset.assetId !== hash) {
          return refused("missing_upload", hash);
        }
      }
      records.push({ kind, history: h });
    }
  }
  const picksByNode = new Map<
    string,
    ReturnType<typeof readSavedSelectPicks>
  >();
  const local = new Map<string, string>();
  const ops: AgentGraphOperation[] = [],
    parents: AgentGraphOperation[] = [],
    wireIds: string[] = [],
    nodeIds: string[] = [];

  if (!isRecord(value.textEditorHistories)) {
    return refused("invalid_manifest");
  }
  for (const [key, record] of Object.entries(value.textEditorHistories)) {
    const id = isRecord(record) ? record.nodeId : null;
    if (
      !safeId(id) ||
      key !==
        "canvas:" +
          encodeURIComponent(value.canvasId) +
          ":node:" +
          encodeURIComponent(id)
    ) {
      return refused("invalid_history");
    }
    const h = noteHistory(record, value.canvasId, ctx.canvas.canvasId, id);
    if (!h) {
      return refused("invalid_history");
    }
    records.push({ kind: "text", history: h });
  }
  for (const [i, n] of cards.entries()) {
    if (
      !(isRecord(n) && safeId(n.id)) ||
      local.has(n.id) ||
      typeof n.type !== "string" ||
      !isRecord(n.data) ||
      !isRecord(n.position)
    ) {
      return refused("invalid_node");
    }
    const card = agentCard(n.type),
      name = `card${i}`,
      d = n.data,
      pos = n.position;
    if (
      !card ||
      card.kind !== n.type ||
      typeof pos.x !== "number" ||
      typeof pos.y !== "number"
    ) {
      return refused("invalid_node");
    }
    const generic = new Set([
      "kind",
      "name",
      "nameCleared",
      ...cardSettings(card),
      ...card.fragments,
      ...RESTORE_KEPT_DATA_KEYS,
    ]);
    if (card.kind === "chat") {
      generic.add("promptLinks");
    }
    if (card.kind === "media") {
      generic.add("media");
      generic.add("image");
    }
    if (card.kind === "object3d") {
      generic.add("model");
    }
    if (card.kind.startsWith("llm")) {
      generic.add("settingIntent");
    }
    for (const [key, v] of Object.entries(d)) {
      if (
        !generic.has(key) &&
        (!Object.hasOwn(card.state, key) ||
          sharedCanvasRevision(card.state[key]) !== sharedCanvasRevision(v))
      ) {
        return refused("unsupported_card_field", key);
      }
    }
    if (d.kind !== undefined && d.kind !== card.kind) {
      return refused("invalid_node");
    }
    if (d.nameCleared !== undefined && typeof d.nameCleared !== "boolean") {
      return refused("invalid_node");
    }
    const keys = new Set([
      "id",
      "type",
      "data",
      "position",
      "width",
      "height",
      "parentId",
      "selected",
      "measured",
      "initialWidth",
      "initialHeight",
      "dragging",
      "resizing",
    ]);
    if (Object.keys(n).some((key) => !keys.has(key))) {
      return refused("unsupported_node_field");
    }
    local.set(n.id, name);
    nodeIds.push(n.id);
    const asset =
      card.kind === "media"
        ? (d.media ?? d.image)
        : card.kind === "object3d"
          ? d.model
          : null;
    let upload: string | undefined;
    if (asset != null) {
      if (!isRecord(asset) || typeof asset.assetId !== "string") {
        return refused("invalid_media");
      }
      upload = uploads[asset.assetId];
      const file = typeof upload === "string" ? resolve(upload) : null;
      if (!isRecord(file) || file.assetId !== asset.assetId) {
        return refused("missing_upload", asset.assetId);
      }
    }
    ops.push({
      op: "create_node",
      kind: card.kind,
      name,
      position: { x: pos.x, y: pos.y },
      upload,
    });
    const settings: Record<string, StoredValue> = {};
    for (const k of cardSettings(card)) {
      const v = d[k];
      if (
        v === undefined ||
        sharedCanvasRevision(v) === sharedCanvasRevision(card.state[k] ?? null)
      ) {
        continue;
      }
      if (!isAgentWireValue(v)) {
        return refused("invalid_settings", k);
      }
      // A Select retains the picked version even when its source's History
      // changes. Restore its native socket identity and bind every payload to
      // an uploaded original held by the importing account on this canvas.
      if (k === "picks" && card.kind === "select") {
        const picks = readSavedSelectPicks({ picks: v });
        if (!Array.isArray(v) || picks.length !== v.length) {
          return refused("invalid_settings", k);
        }
        const bound: Array<ReturnType<typeof readSavedSelectPicks>[number]> =
          [];
        for (const p of picks) {
          const hash = p.item.payload.assetId,
            token = uploads[hash];
          const file = typeof token === "string" ? resolve(token) : null;
          if (
            !isRecord(file) ||
            file.assetId !== hash ||
            file.kind !== "image"
          ) {
            return refused("missing_upload", hash);
          }
          const retained = readSavedSelectPicks({
            picks: [{ ...p, item: { ...p.item, payload: file } }],
          })[0];
          if (!retained) {
            return refused("invalid_settings", k);
          }
          bound.push(retained);
        }
        picksByNode.set(n.id, bound);
        settings[k] = bound.map((p) => p.socketKey);
        continue;
      }
      settings[k] =
        k === "setup" || k === "editAudio" ? importedCardMedia(v, uploads) : v;
    }
    if (
      (n.width !== undefined &&
        (typeof n.width !== "number" || n.width < 1 || n.width > 10_000)) ||
      (n.height !== undefined &&
        (typeof n.height !== "number" || n.height < 1 || n.height > 10_000)) ||
      (d.name !== undefined &&
        (typeof d.name !== "string" || d.name.length > 160))
    ) {
      return refused("invalid_node");
    }
    ops.push({
      op: "configure_node",
      node: { name },
      settings,
      ...(typeof d.name === "string" ? { label: d.name } : {}),
      ...(typeof n.width === "number" ? { width: n.width } : {}),
      ...(typeof n.height === "number" ? { height: n.height } : {}),
    });
    for (const key of card.fragments) {
      const markdown = d[key];
      if (markdown === undefined || markdown === "") {
        continue;
      }
      if (
        typeof markdown !== "string" ||
        (key !== "userPrompt" &&
          key !== "systemPrompt" &&
          key !== "contextPrompt")
      ) {
        return refused("unsupported_prompt", key);
      }
      ops.push({
        op: "set_prompt",
        node: { name },
        field: key === "userPrompt" ? "user" : "context",
        markdown,
      });
    }
  }
  for (const n of cards) {
    if (n.parentId === undefined) {
      continue;
    }
    const parent = local.get(n.parentId),
      name = local.get(n.id);
    if (!(parent && name)) {
      return refused("invalid_frame");
    }
    parents.push({
      op: "configure_node",
      node: { name },
      parent: { name: parent },
      position: n.position,
    });
  }
  ops.push(...parents);
  const incomingSelect = new Map<string, { source: string; handle: string }>();
  for (const e of value.snapshot.edges) {
    if (
      !(isRecord(e) && safeId(e.id)) ||
      typeof e.source !== "string" ||
      typeof e.target !== "string" ||
      typeof e.sourceHandle !== "string" ||
      typeof e.targetHandle !== "string"
    ) {
      return refused("invalid_wire");
    }
    const source = local.get(e.source),
      target = local.get(e.target);
    if (!(source && target) || wireIds.includes(e.id)) {
      return refused("invalid_wire");
    }
    if (e.targetHandle === "select-in") {
      incomingSelect.set(e.target, {
        source: e.source,
        handle: e.sourceHandle,
      });
    }
    wireIds.push(e.id);
    ops.push({
      op: "connect",
      source: { name: source },
      target: { name: target },
      sourceHandle: e.sourceHandle,
      targetHandle: e.targetHandle,
    });
  }
  if (
    records.some(
      ({ kind, history: h }) =>
        kind === "text" &&
        cards.find((n) => n.id === h.nodeId)?.type !== "textEditor"
    )
  ) {
    return refused("invalid_history");
  }
  if (ops.length) {
    // Import is one transaction. Stage on the detached document before publishing any rows.
    let index = 0;
    try {
      stageAgentGraphEdits({
        doc: ctx.graph.doc,
        canvasId: ctx.canvas.canvasId,
        operations: ops,
        now: Date.now(),
        extended: true,
        resolveUpload: resolve,
        allocateId: () => nodeIds[index++] ?? crypto.randomUUID(),
        importing: true,
        selectPicks: (_doc, id) => picksByNode.get(id) ?? [],
        dynamicSource: (id, handle) => {
          if (handle.startsWith("chat-prompt:")) {
            const chat = records.find(
              (r) => r.kind === "chat" && r.history.nodeId === id
            );
            if (!chat) {
              return false;
            }
            return chatHistoryBlocks(chat.history).some(
              (b) => b.handle === handle
            );
          }
          return (picksByNode.get(id) ?? []).some(
            (p) =>
              handle === `select-item:${encodeURIComponent(p.socketKey)}` &&
              incomingSelect.get(id)?.source === p.sourceNodeId &&
              incomingSelect.get(id)?.handle === p.sourceHandle
          );
        },
      });
    } catch (cause) {
      if (cause instanceof AgentGraphEditError) {
        return refused(cause.code, cause.message);
      }
      throw cause;
    }
    for (const n of cards) {
      const fields = nodesOf(ctx.graph.doc).get(n.id)?.get("data");
      if (!(fields instanceof Y.Map)) {
        throw new Error("Missing imported node data");
      }
      if (n.type === "chat" && n.data.promptLinks !== undefined) {
        if (!isRecord(n.data.promptLinks)) {
          return refused("invalid_settings", "promptLinks");
        }
        const links: Record<string, string> = {};
        for (const [key, target] of Object.entries(n.data.promptLinks)) {
          if (!(/^p-[a-z0-9-]+$/iu.test(key) && safeId(target))) {
            return refused("invalid_settings", "promptLinks");
          }
          if (
            nodesOf(ctx.graph.doc).get(target)?.get("type") === "textEditor"
          ) {
            links[key] = target;
          }
        }
        fields.set("promptLinks", links);
      }
      if (typeof n.data.nameCleared === "boolean") {
        fields.set("nameCleared", n.data.nameCleared);
      }
      if (n.data.settingIntent !== undefined) {
        const intent = n.data.settingIntent,
          settings = fields.get("settings");
        if (
          !isRecord(intent) ||
          intent.version !== 1 ||
          !isRecord(intent.explicitKeys) ||
          !isRecord(settings)
        ) {
          return refused("invalid_settings", "settingIntent");
        }
        for (const [m, keys] of Object.entries(intent.explicitKeys)) {
          const values = settings[m];
          if (
            !(
              ["text", "image", "video", "audio"].includes(m) &&
              Array.isArray(keys)
            ) ||
            keys.length > 128 ||
            !keys.every(
              (k) =>
                typeof k === "string" &&
                isRecord(values) &&
                Object.hasOwn(values, k)
            )
          ) {
            return refused("invalid_settings", "settingIntent");
          }
        }
        fields.set("settingIntent", {
          version: 1,
          explicitKeys: intent.explicitKeys,
        });
      }
    }
    for (const e of value.snapshot.edges) {
      if (e.type !== undefined && e.type !== "flow") {
        return refused("unsupported_wire_field");
      }
      if (
        Object.keys(e).some(
          (key) =>
            ![
              "id",
              "source",
              "target",
              "sourceHandle",
              "targetHandle",
              "type",
              "data",
              "selected",
            ].includes(key)
        )
      ) {
        return refused("unsupported_wire_field");
      }
      const entry = [...wiresOf(ctx.graph.doc)].find(
        ([, w]) =>
          w.get("source") === e.source &&
          w.get("target") === e.target &&
          w.get("sourceHandle") === e.sourceHandle &&
          w.get("targetHandle") === e.targetHandle
      );
      if (!entry) {
        throw new Error("Missing imported edge");
      }
      const [id, map] = entry;
      if (id !== e.id && wiresOf(ctx.graph.doc).has(e.id)) {
        return refused("invalid_wire");
      }
      const dest =
        id === e.id ? map : wiresOf(ctx.graph.doc).set(e.id, map.clone());
      if (id !== e.id) {
        wiresOf(ctx.graph.doc).delete(id);
      }
      const d = dest.get("data");
      if (e.data !== undefined) {
        if (
          !(isRecord(e.data) && d instanceof Y.Map) ||
          Object.keys(e.data).some(
            (k) =>
              ![
                "state",
                "wireBands",
                "llmInputIntent",
                "llmKeyframeTime",
                "llmSelectedKeyframeTimes",
                "composeLayer",
              ].includes(k)
          )
        ) {
          return refused("unsupported_wire_field");
        }
        if (e.data.llmKeyframeTime !== undefined) {
          const time = readKeyframeTime(e.data);
          if (time === undefined || e.targetHandle !== "llm-data") {
            return refused("invalid_keyframe_time");
          }
          d.set("llmKeyframeTime", { version: 1, time });
        }
        if (e.data.llmSelectedKeyframeTimes !== undefined) {
          const times = e.data.llmSelectedKeyframeTimes;
          if (!isRecord(times) || e.targetHandle !== "llm-data") {
            return refused("invalid_keyframe_time");
          }
          const normalized = new Map<
            string,
            { version: number; time: number }
          >();
          for (const [key, saved] of Object.entries(times)) {
            const time = readKeyframeTime({ llmKeyframeTime: saved });
            if (time === undefined) {
              return refused("invalid_keyframe_time");
            }
            normalized.set(key, { version: 1, time });
          }
          d.set("llmSelectedKeyframeTimes", Object.fromEntries(normalized));
        }
        if (e.data.composeLayer !== undefined) {
          const layer = readComposeLayer(e.data.composeLayer);
          if (!layer || e.targetHandle !== "compose-in") {
            return refused("invalid_compose_layer");
          }
          d.set("composeLayer", layer);
        }
        if (e.data.state !== undefined) {
          d.set("state", "idle");
        }
        if (e.data.wireBands !== undefined) {
          if (!validWireBands(e.data.wireBands)) {
            return refused("invalid_wire_bands");
          }
          d.set("wireBands", e.data.wireBands);
        }
      }
      if (
        isRecord(e.data) &&
        d instanceof Y.Map &&
        e.data.llmInputIntent !== undefined
      ) {
        const v = e.data.llmInputIntent;
        if (
          !isRecord(v) ||
          v.version !== 1 ||
          !isRecord(v.intent) ||
          !["automatic", "excluded", "explicit"].includes(
            String(v.intent.kind)
          ) ||
          (v.intent.kind === "explicit" &&
            (typeof v.intent.role !== "string" ||
              !wireRoles.slice(2).includes(v.intent.role)))
        ) {
          return refused("invalid_wire_role");
        }
        d.set("llmInputIntent", v);
      }
    }
    nameAgentCopies(ctx.graph.doc);
    if (!ctx.tx.writeCanvas(Date.now(), true)) {
      throw new Error("Import did not commit");
    }
    for (const { kind, history: h } of records) {
      if (!ctx.tx.writeImportedHistory(kind, h.nodeId, h)) {
        throw new Error("Imported history did not commit");
      }
    }
  }
  return { kind: "imported", nodes: cards.length, edges: wireIds.length };
}
