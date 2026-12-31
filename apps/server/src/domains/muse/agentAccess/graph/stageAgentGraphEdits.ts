import { clearNanoBananaBackground } from "@splayflo/flow/headless";
import * as Y from "@splayflo/sync/document";
import {
  GENERATION_SETTING_TYPES,
  MUSE_TEXT_PROMPT_FIELDS,
} from "@splayflo/wire";
import { isRecord } from "@/types/typeguards";
import { AgentGraphEditError } from "./AgentGraphEditError";
import { nativeField } from "./agentCardSetting";
import {
  agentCard,
  agentPromptField,
  cardSettings,
  catalogConnection,
  catalogSingle,
  hasAgentPrompts,
} from "./agentCatalog";
import { connectionSource } from "./agentConnectionSource";
import { isAgentGraphInverse } from "./agentGraphValidation";
import {
  readAgentPromptMarkdown,
  writeAgentPromptMarkdown,
} from "./agentPromptCodec";
import { editableAgentWire } from "./agentTextSockets";
import {
  isAgentWireValue,
  readAgentWireFields,
  writeAgentWireFields,
} from "./agentWireFields";
import { createAgentGraphNode } from "./createAgentGraphNode";
import { createAgentNoteHistory } from "./createAgentNoteHistory";
import { AGENT_GRAPH_LIMITS } from "./graphLimits";
import {
  appendRank,
  dataOf,
  historyRevision,
  identityOf,
  inputRevision,
  inputWires,
  nodesOf,
  readAgentWires,
  readPosition,
  revisionOf,
  sameIdentity,
  wiresOf,
  yRevision,
} from "./graphState";
import { insertReplaceFallback } from "./insertReplaceFallback";
import { promptRevision } from "./inspectAgentGraph";
import { UnsupportedPromptError } from "./promptTree";
import type {
  AgentGraphIdentity,
  AgentGraphInverse,
  AgentGraphOperation,
  AgentGraphStaged,
  AgentNodeRef,
  AgentPromptChange,
} from "./types";

type StageArgs = {
  doc: Y.Doc;
  canvasId: string;
  operations: readonly AgentGraphOperation[];
  now: number;
  allocateId?: () => string;
  extended?: boolean;
  importing?: boolean;
  dynamicSource?: (id: string, handle: string, doc: Y.Doc) => boolean;
  selectPicks?: (doc: Y.Doc, id: string, keys: string[]) => unknown;
  resolveUpload?: (token: string) => unknown;
};

function labelFor(kind: string, names: Set<string>): string {
  const base =
    agentCard(kind)?.kind === "textEditor"
      ? "Note"
      : (agentCard(kind)?.title ?? kind);
  let label = base;
  for (let suffix = 2; names.has(label.toLowerCase()); suffix += 1) {
    label = `${base} ${suffix}`;
  }
  names.add(label.toLowerCase());
  return label;
}

function validCardSetting(
  key: string,
  value: unknown,
  initial: unknown
): boolean {
  if (
    key === "audioTakeChoices" ||
    key === "sequencePairPrompts" ||
    key === "clipOverrides"
  ) {
    return (
      isRecord(value) &&
      Object.entries(value).every(
        ([id, v]) =>
          id.length > 0 &&
          id.length <= 512 &&
          typeof v === "string" &&
          v.length <= (key === "sequencePairPrompts" ? 12_000 : 512)
      )
    );
  }
  if (key === "clipTake") {
    return (
      value === null ||
      (typeof value === "number" && Number.isSafeInteger(value) && value >= 1)
    );
  }
  if (key === "runCount") {
    return (
      typeof value === "number" &&
      Number.isInteger(value) &&
      value >= 1 &&
      value <= 8
    );
  }
  if (key === "modelRef") {
    return (
      typeof value === "string" &&
      /^[a-z0-9_-]+:[A-Za-z0-9_./:-]{1,250}$/u.test(value)
    );
  }
  if (key === "labeledReferences") {
    return typeof value === "boolean";
  }
  if (value === null) {
    return initial === null;
  }
  if (typeof value === "string") {
    return (
      (typeof initial === "string" ||
        initial === null ||
        initial === undefined) &&
      value.length <= 2048
    );
  }
  if (typeof value === "boolean" || typeof value === "number") {
    return typeof initial === typeof value;
  }
  if (
    typeof value !== "object" ||
    typeof initial !== "object" ||
    Array.isArray(value) !== Array.isArray(initial)
  ) {
    return false;
  }
  const safe = (obj: unknown): boolean =>
    typeof obj !== "object" ||
    obj === null ||
    Object.entries(obj).every(
      ([k, v]) =>
        !/assetId|url|path|^gen$|^accepted$|^__proto__$|^constructor$|^prototype$/iu.test(
          k
        ) && safe(v)
    );
  return safe(value);
}
function checkTextLength(text: string, operation: number): void {
  if (text.length > AGENT_GRAPH_LIMITS.markdownCharacters) {
    throw new AgentGraphEditError(
      "size_limit",
      operation,
      "Shorten the Markdown to the advertised text limit."
    );
  }
}

function checkCreation(
  operation: Extract<AgentGraphOperation, { op: "create_node" }>,
  index: number,
  names: Map<string, AgentGraphIdentity>
): void {
  if (
    !/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/u.test(operation.name) ||
    operation.name.length > AGENT_GRAPH_LIMITS.nameCharacters ||
    names.has(operation.name) ||
    ![operation.position.x, operation.position.y].every(
      (coordinate) =>
        Number.isFinite(coordinate) &&
        Math.abs(coordinate) <= AGENT_GRAPH_LIMITS.position
    ) ||
    !agentCard(operation.kind) ||
    (operation.text !== undefined &&
      agentCard(operation.kind)?.kind !== "textEditor")
  ) {
    throw new AgentGraphEditError(
      "invalid_operation",
      index,
      "Use a unique batch name, a supported card kind, and a valid position. Initial text belongs on a Note."
    );
  }
  checkTextLength(operation.text ?? "", index);
}

function checkRevisions(
  expected: string | undefined,
  current: string,
  local: boolean,
  operation: number,
  nodeId: string
): void {
  if (
    (expected === undefined && !local) ||
    (expected !== undefined && expected !== current)
  ) {
    throw new AgentGraphEditError(
      "conflict",
      operation,
      "Re-inspect this card and its input before retrying.",
      { nodeId }
    );
  }
}

function stage(
  {
    doc,
    canvasId,
    operations,
    now,
    extended,
    resolveUpload,
    dynamicSource,
    selectPicks,
    importing,
    allocateId = () => crypto.randomUUID(),
  }: StageArgs,
  base: Y.Doc
): AgentGraphStaged {
  const nodes = nodesOf(doc);
  const wires = wiresOf(doc);
  const startNodes = nodesOf(base);
  const startWires = readAgentWires(base);
  const fields: NonNullable<AgentGraphInverse["fields"]> = [];
  const allowedWire = extended ? catalogConnection : editableAgentWire;
  const createdNodes: AgentGraphStaged["createdNodes"] = [];
  const createdWireIds = new Set<string>();
  const removed: AgentGraphInverse["removed"] = [];
  const historyWrites: AgentGraphStaged["historyWrites"] = [];
  const editedPrompts = new Map<string, AgentGraphInverse["prompts"][number]>();
  const affected = new Set<string>();
  const summary: string[] = [];
  const locals = new Map<string, AgentGraphIdentity>();
  const names = new Set<string>();
  for (const node of nodes.values()) {
    const label = node instanceof Y.Map ? dataOf(node)?.get("name") : null;
    if (typeof label === "string") {
      names.add(label.toLowerCase());
    }
  }

  function target(ref: AgentNodeRef, operation: number) {
    const local = "name" in ref;
    const identity = local ? locals.get(ref.name) : ref;
    const map = identity === undefined ? undefined : nodes.get(identity.id);
    const current =
      identity === undefined ? null : identityOf(identity.id, map);
    if (
      !(
        identity &&
        current &&
        map instanceof Y.Map &&
        sameIdentity(identity, current)
      )
    ) {
      throw new AgentGraphEditError(
        "conflict",
        operation,
        "This card is unavailable or has been replaced. Re-inspect the canvas.",
        { nodeId: identity?.id }
      );
    }
    return { identity, map, local };
  }

  for (const [index, operation] of operations.entries()) {
    switch (operation.op) {
      case "create_node": {
        checkCreation(operation, index, locals);
        if (
          !extended &&
          (operation.upload ||
            !["note", "generate_text"].includes(operation.kind))
        ) {
          throw new AgentGraphEditError(
            "invalid_operation",
            index,
            "Canvas management permission required."
          );
        }
        const media = operation.upload
          ? resolveUpload?.(operation.upload)
          : undefined;
        if (
          operation.upload &&
          (!media ||
            (operation.kind !== "media" && operation.kind !== "object3d") ||
            typeof media !== "object" ||
            !("kind" in media) ||
            (operation.kind === "object3d") !== (media.kind === "model"))
        ) {
          throw new AgentGraphEditError(
            "invalid_operation",
            index,
            "Upload this file to the current canvas first."
          );
        }
        const id = allocateId();
        if (nodes.has(id) || id === "") {
          throw new Error("Could not allocate a unique agent card ID.");
        }
        const label = labelFor(operation.kind, names);
        const map = createAgentGraphNode(doc, id, label, operation, media);
        const identity = identityOf(id, map);
        if (!identity) {
          throw new Error("Could not identify the staged card.");
        }
        locals.set(operation.name, identity);
        createdNodes.push({
          ...identity,
          name: operation.name,
          label,
          kind: operation.kind,
        });
        affected.add(id);
        const text = operation.text ?? "";
        if (
          agentCard(operation.kind)?.kind === "textEditor" &&
          text.trim() !== ""
        ) {
          historyWrites.push(
            createAgentNoteHistory(canvasId, id, allocateId(), text, now)
          );
        }
        summary.push(`Create ${label}`);
        break;
      }
      case "configure_node": {
        const { identity, map, local } = target(operation.node, index);
        const card = agentCard(map.get("type"));
        const data = dataOf(map);
        if (!(extended && card && data)) {
          throw new AgentGraphEditError(
            "invalid_operation",
            index,
            "Canvas management permission required."
          );
        }
        checkRevisions(
          operation.revision,
          revisionOf(yRevision(startNodes.get(identity.id)) ?? null),
          local,
          index,
          identity.id
        );
        const write = (scope: "node" | "data", key: string, value: unknown) => {
          const holder = scope === "node" ? map : data;
          const previous = holder.get(key);
          if (
            !(
              local ||
              fields.some(
                (f) =>
                  f.node.id === identity.id &&
                  f.scope === scope &&
                  f.key === key
              )
            )
          ) {
            if (previous !== undefined && !isAgentWireValue(previous)) {
              throw new AgentGraphEditError(
                "invalid_operation",
                index,
                "Unsupported field representation."
              );
            }
            fields.push({
              node: identity,
              scope,
              key,
              previous: previous ?? null,
              absent: previous === undefined,
              revision: "",
            });
          }
          if (value === undefined) {
            holder.delete(key);
          } else {
            holder.set(key, structuredClone(value));
          }
        };
        if (operation.upload !== undefined) {
          const file =
            operation.upload === null
              ? null
              : resolveUpload?.(operation.upload);
          if (
            (card.kind !== "media" && card.kind !== "object3d") ||
            (operation.upload !== null &&
              (!isRecord(file) ||
                (card.kind === "object3d") !== (file.kind === "model")))
          ) {
            throw new AgentGraphEditError(
              "invalid_operation",
              index,
              "Supply a compatible upload for this card."
            );
          }
          write("data", card.kind === "object3d" ? "model" : "media", file);
          if (card.kind === "media" && data.has("image")) {
            write("data", "image", undefined);
          }
        }
        if (operation.parent !== undefined) {
          const parent =
            operation.parent === null ? null : target(operation.parent, index);
          if (
            card.kind === "group" ||
            (parent && parent.map.get("type") !== "group")
          ) {
            throw new AgentGraphEditError(
              "invalid_operation",
              index,
              "Only ordinary cards can join a frame."
            );
          }
          const old = map.get("parentId");
          const origin =
            typeof old === "string"
              ? readPosition(nodes.get(old)?.get("position"))
              : null;
          const destination = parent
            ? readPosition(parent.map.get("position"))
            : null;
          const p = readPosition(map.get("position"));
          if (!p || (parent && !destination)) {
            throw new AgentGraphEditError(
              "invalid_operation",
              index,
              "Missing frame position."
            );
          }
          write("node", "parentId", parent?.identity.id);
          write("node", "position", {
            x: p.x + (origin?.x ?? 0) - (destination?.x ?? 0),
            y: p.y + (origin?.y ?? 0) - (destination?.y ?? 0),
          });
        }
        if (operation.position) {
          write("node", "position", operation.position);
        }
        if (operation.width !== undefined) {
          write("node", "width", operation.width);
        }
        if (operation.height !== undefined) {
          write("node", "height", operation.height);
        }
        if (operation.label !== undefined) {
          write("data", "name", operation.label);
          write("data", "nameCleared", operation.label === "");
        }
        const previousModel = data.get("modelRef");
        const candidate = { ...data.toJSON(), ...operation.settings };
        for (const [key, value] of Object.entries(operation.settings ?? {})) {
          if (card.kind === "select" && key === "picks") {
            const chosen =
              Array.isArray(value) &&
              value.every((v): v is string => typeof v === "string") &&
              new Set(value).size === value.length &&
              selectPicks?.(doc, identity.id, value);
            if (
              !(Array.isArray(value) && Array.isArray(chosen)) ||
              chosen.length !== value.length
            ) {
              throw new AgentGraphEditError(
                "invalid_operation",
                index,
                "Supply current pickChoices keys in the requested order."
              );
            }
            write("data", "picks", chosen);
            continue;
          }
          const native = nativeField(
            card.kind,
            key,
            candidate,
            value,
            index,
            resolveUpload
          );
          if (
            !(
              cardSettings(card).includes(key) &&
              (native.kind === "value" ||
                validCardSetting(key, value, card.state[key]))
            )
          ) {
            throw new AgentGraphEditError(
              "invalid_operation",
              index,
              `Unsupported setting for ${card.title}: ${key}`
            );
          }
          if (key === "settings" && card.kind.startsWith("llm")) {
            if (!isRecord(value)) {
              throw new AgentGraphEditError(
                "invalid_operation",
                index,
                "Supply settings by modality."
              );
            }
            const previous = data.get("settings"),
              intent = data.get("settingIntent");
            const next = { ...(isRecord(previous) ? previous : {}) };
            const explicit = {
              ...(isRecord(intent) && isRecord(intent.explicitKeys)
                ? intent.explicitKeys
                : {}),
            };
            const types: Readonly<
              Record<string, Readonly<Record<string, string>>>
            > = GENERATION_SETTING_TYPES;
            for (const [modality, patch] of Object.entries(value)) {
              const bucket = types[modality];
              if (
                !(Object.hasOwn(types, modality) && bucket && isRecord(patch))
              ) {
                throw new AgentGraphEditError(
                  "invalid_operation",
                  index,
                  "Unknown settings modality."
                );
              }
              const merged = {
                ...(isRecord(next[modality]) ? next[modality] : {}),
              };
              const pins = new Set(
                Array.isArray(explicit[modality]) ? explicit[modality] : []
              );
              for (const [setting, val] of Object.entries(patch)) {
                if (
                  !Object.hasOwn(bucket, setting) ||
                  (val !== null && typeof val !== bucket[setting])
                ) {
                  throw new AgentGraphEditError(
                    "invalid_operation",
                    index,
                    `Invalid ${modality} setting: ${setting}`
                  );
                }
                if (val === null) {
                  delete merged[setting];
                  pins.delete(setting);
                } else {
                  merged[setting] = val;
                  pins.add(setting);
                }
              }
              next[modality] = merged;
              explicit[modality] = [...pins].sort();
            }
            write("data", "settings", next);
            write("data", "settingIntent", {
              version: 1,
              explicitKeys: explicit,
            });
          } else {
            write("data", key, native.kind === "value" ? native.value : value);
          }
        }
        const nextModel = operation.settings?.modelRef;
        if (typeof nextModel === "string" && nextModel !== previousModel) {
          const supplied = operation.settings?.settings;
          if (card.kind === "imageUpscale" && supplied === undefined) {
            write("data", "settings", {});
          }
          if (
            card.kind === "llmImage" &&
            !(
              isRecord(supplied) &&
              isRecord(supplied.image) &&
              Object.hasOwn(supplied.image, "background")
            )
          ) {
            const cleared = clearNanoBananaBackground(data.toJSON(), nextModel);
            if (cleared) {
              write("data", "settings", cleared.settings);
              write("data", "settingIntent", cleared.settingIntent);
            }
          }
        }
        affected.add(identity.id);
        summary.push(`Configure ${card.title}`);
        break;
      }
      case "set_prompt": {
        const { identity, map, local } = target(operation.node, index);
        const { id } = identity;
        const field = agentPromptField(map.get("type"), operation.field);
        if (
          (map.get("type") === "chat" && operation.field !== "context") ||
          field === undefined ||
          !(extended
            ? hasAgentPrompts(map.get("type"))
            : map.get("type") === "llmText")
        ) {
          throw new AgentGraphEditError(
            "invalid_operation",
            index,
            "Choose a Context or User field on a supported generator.",
            { nodeId: id }
          );
        }
        checkTextLength(operation.markdown, index);
        const promptKey = `${id}:${operation.field}`;
        const earlier = editedPrompts.get(promptKey);
        const fragment = dataOf(map)?.get(field.key);
        const original = startNodes.get(id);
        const firstRevision = local
          ? (earlier?.revision ?? promptRevision(fragment))
          : promptRevision(
              original instanceof Y.Map
                ? dataOf(original)?.get(field.key)
                : undefined
            );
        checkRevisions(
          operation.fieldRevision,
          firstRevision,
          local,
          index,
          id
        );
        checkRevisions(
          operation.inputRevision,
          inputRevision(startWires, id, field.handle),
          local,
          index,
          id
        );
        const driving = inputWires(readAgentWires(doc), id, field.handle);
        if (driving.length > 1) {
          throw new AgentGraphEditError(
            "conflict",
            index,
            "Multiple wires drive this socket. Resolve them in Muse.",
            { nodeId: id }
          );
        }
        if (driving[0]) {
          throw new AgentGraphEditError(
            "input_driven",
            index,
            "Disconnect the observed wire before editing the local prompt.",
            { nodeId: id, wire: driving[0] }
          );
        }
        if (!(fragment instanceof Y.XmlFragment)) {
          throw new AgentGraphEditError(
            "unsupported_markdown",
            index,
            "Open and save the prompt in Muse to update its stored format.",
            { nodeId: id }
          );
        }
        try {
          const markdown =
            earlier?.markdown ?? readAgentPromptMarkdown(fragment);
          writeAgentPromptMarkdown(fragment, operation.markdown);
          editedPrompts.set(promptKey, {
            node: identity,
            field: operation.field,
            markdown,
            revision: firstRevision,
            inputRevision: "",
          });
        } catch (error) {
          if (error instanceof UnsupportedPromptError) {
            throw new AgentGraphEditError(
              "unsupported_markdown",
              index,
              error.message,
              { nodeId: id }
            );
          }
          throw error;
        }
        affected.add(id);
        summary.push(`Edit ${field.label} prompt`);
        break;
      }
      case "connect": {
        const source = target(operation.source, index);
        const destination = target(operation.target, index);
        const { sourceHandle, targetHandle } = operation;
        const output = connectionSource(doc, source.identity.id, sourceHandle);
        if (
          !(
            allowedWire(
              source.map.get("type"),
              sourceHandle,
              destination.map.get("type"),
              targetHandle,
              output.data
            ) ||
            (extended &&
              agentCard(source.map.get("type"))?.dynamicTargets?.includes(
                `${String(destination.map.get("type"))}/${targetHandle}`
              ) &&
              dynamicSource?.(source.identity.id, sourceHandle, doc))
          )
        ) {
          throw new AgentGraphEditError(
            "unsupported_connection",
            index,
            "Choose compatible output and input handles from the catalog."
          );
        }
        const sourceId = source.identity.id;
        const targetId = destination.identity.id;
        checkRevisions(
          operation.inputRevision,
          inputRevision(startWires, targetId, targetHandle),
          destination.local,
          index,
          targetId
        );
        const existing = inputWires(
          readAgentWires(doc),
          targetId,
          targetHandle
        );
        if (
          catalogSingle(destination.map.get("type"), targetHandle) &&
          existing.length > 0
        ) {
          throw new AgentGraphEditError(
            existing.length === 1 ? "input_occupied" : "conflict",
            index,
            existing.length === 1
              ? "Disconnect the observed wire before adding a replacement."
              : "Multiple wires drive this socket. Resolve them in Muse.",
            {
              nodeId: targetId,
              wire: existing.length === 1 ? existing[0] : undefined,
            }
          );
        }
        if (
          existing.some(
            (wire) =>
              wire.source === sourceId && wire.sourceHandle === sourceHandle
          )
        ) {
          throw new AgentGraphEditError(
            "conflict",
            index,
            "This connection already exists.",
            { nodeId: targetId }
          );
        }
        if (sourceId === targetId) {
          throw new AgentGraphEditError(
            "unsupported_connection",
            index,
            "A card cannot connect to itself."
          );
        }
        const nativeId = `xy-edge__${sourceId}${sourceHandle}-${targetId}${targetHandle}`;
        const id = wires.has(nativeId) ? allocateId() : nativeId;
        if (id === "" || wires.has(id)) {
          throw new Error("Could not allocate a unique agent wire ID.");
        }
        const label = agentCard("coalesce")?.title ?? "Coalesce";
        const fallback =
          extended &&
          !importing &&
          destination.map.get("type") === "replace" &&
          targetHandle === "replace-in" &&
          source.map.get("type") !== "coalesce" &&
          output.datatype === "image"
            ? insertReplaceFallback(
                doc,
                sourceId,
                sourceHandle,
                targetId,
                existing,
                allocateId,
                label
              )
            : null;
        if (fallback) {
          createdNodes.push({
            ...fallback.identity,
            name: "",
            label,
            kind: "coalesce",
          });
          affected.add(fallback.identity.id);
          for (const wire of fallback.wires) {
            createdWireIds.add(wire);
          }
        }
        const rank = appendRank(wires);
        writeAgentWireFields(doc, id, {
          source: fallback?.identity.id ?? sourceId,
          sourceHandle: fallback ? "coalesce-out" : sourceHandle,
          target: targetId,
          targetHandle,
          type: "flow",
          data: {},
          ...(rank === null ? {} : { rank }),
        });
        createdWireIds.add(id);
        affected.add(sourceId);
        affected.add(targetId);
        summary.push(
          `Connect ${agentCard(source.map.get("type"))?.title ?? "card"} to ${targetHandle === MUSE_TEXT_PROMPT_FIELDS.context.handle ? "Context" : targetHandle === MUSE_TEXT_PROMPT_FIELDS.user.handle ? "User" : "Inputs"}`
        );
        break;
      }
      case "disconnect": {
        const wire = readAgentWires(doc).find((candidate) =>
          sameIdentity(candidate, operation.wire)
        );
        const original = startWires.find((candidate) =>
          sameIdentity(candidate, operation.wire)
        );
        if (!(wire && original) || original.revision !== operation.revision) {
          throw new AgentGraphEditError(
            "conflict",
            index,
            "This wire changed or no longer exists. Re-inspect the canvas."
          );
        }
        const source = nodes.get(wire.source);
        const destination = nodes.get(wire.target);
        const sourceId = identityOf(wire.source, source);
        const targetId = identityOf(wire.target, destination);
        const map = wires.get(wire.id);
        if (
          !(
            map instanceof Y.Map &&
            source instanceof Y.Map &&
            destination instanceof Y.Map
          ) ||
          sourceId === null ||
          targetId === null ||
          !(
            extended ||
            allowedWire(
              source.get("type"),
              wire.sourceHandle,
              destination.get("type"),
              wire.targetHandle
            )
          )
        ) {
          throw new AgentGraphEditError(
            "unsupported_connection",
            index,
            "This wire is outside the editable socket contract."
          );
        }
        if (
          wire.targetHandle !== null &&
          catalogSingle(destination.get("type"), wire.targetHandle) &&
          inputWires(readAgentWires(doc), wire.target, wire.targetHandle)
            .length > 1
        ) {
          throw new AgentGraphEditError(
            "conflict",
            index,
            "Multiple wires drive this socket. Resolve them in Muse.",
            { nodeId: wire.target }
          );
        }
        removed.push({
          wire: original,
          fields: readAgentWireFields(map, index),
          source: sourceId,
          target: targetId,
          inputRevision: "",
        });
        wires.delete(wire.id);
        affected.add(wire.source);
        affected.add(wire.target);
        summary.push("Disconnect wire");
        break;
      }
      default:
        throw new AgentGraphEditError(
          "invalid_operation",
          index,
          "Use a supported edit operation."
        );
    }
  }

  const finalWires = readAgentWires(doc);
  const createdWires = finalWires.filter(({ id }) => createdWireIds.has(id));
  const createdIds = new Set(createdNodes.map(({ id }) => id));
  const promptChanges: AgentPromptChange[] = [];
  const undonePrompts: AgentGraphInverse["prompts"] = [];
  for (const prompt of editedPrompts.values()) {
    const node = nodes.get(prompt.node.id);
    const { key, handle } = agentPromptField(node?.get("type"), prompt.field);
    const fragment = node instanceof Y.Map ? dataOf(node)?.get(key) : undefined;
    if (!(fragment instanceof Y.XmlFragment)) {
      throw new Error("The staged prompt disappeared.");
    }
    const afterRevision = promptRevision(fragment);
    if (afterRevision === prompt.revision) {
      continue;
    }
    promptChanges.push({
      node: prompt.node,
      field: prompt.field,
      beforeRevision: prompt.revision,
      afterRevision,
      before: prompt.markdown,
      after: readAgentPromptMarkdown(fragment),
    });
    if (!createdIds.has(prompt.node.id)) {
      undonePrompts.push({
        ...prompt,
        revision: afterRevision,
        inputRevision: inputRevision(finalWires, prompt.node.id, handle),
      });
    }
  }
  const inverse: AgentGraphInverse = {
    version: 1,
    ...(fields.length
      ? {
          fields: fields.map((f) => ({
            ...f,
            revision: revisionOf(yRevision(nodes.get(f.node.id))),
          })),
        }
      : {}),
    nodes: createdNodes.map(({ id, incarnation, kind }) => {
      const record = historyWrites.find(({ nodeId }) => nodeId === id);
      return {
        node: { id, incarnation },
        kind,
        revision: revisionOf([
          yRevision(nodes.get(id)),
          finalWires.filter((wire) => wire.source === id || wire.target === id),
        ]),
        historyRevision:
          historyRevision(
            record ? { kind: "present", record } : { kind: "absent" }
          ) ?? "",
      };
    }),
    prompts: undonePrompts,
    added: createdWires.map((wire) => ({
      wire,
      inputRevision: inputRevision(
        finalWires,
        wire.target,
        wire.targetHandle ?? ""
      ),
    })),
    removed: removed.map((entry) => ({
      ...entry,
      inputRevision: inputRevision(
        finalWires,
        entry.wire.target,
        entry.wire.targetHandle ?? ""
      ),
    })),
  };
  if (!(importing || isAgentGraphInverse(inverse))) {
    throw new AgentGraphEditError(
      "invalid_operation",
      null,
      "This edit cannot be undone safely."
    );
  }
  return {
    createdNodes,
    createdWires,
    removedWires: removed.map(({ wire }) => wire),
    historyWrites,
    inverse,
    promptChanges,
    summary,
    affectedNodeIds: [...affected],
  };
}

/** Validate and stage the entire batch before modifying the caller's transaction draft. */
export function stageAgentGraphEdits(args: StageArgs): AgentGraphStaged {
  if (
    args.operations.length === 0 ||
    args.operations.length >
      (args.importing ? 8192 : AGENT_GRAPH_LIMITS.operations)
  ) {
    throw new AgentGraphEditError(
      "size_limit",
      null,
      "Supply a nonempty batch within the advertised operation limit."
    );
  }
  const doc = new Y.Doc({ gc: args.doc.gc });
  try {
    Y.applyUpdate(doc, Y.encodeStateAsUpdate(args.doc));
    const baseVector = Y.encodeStateVector(args.doc);
    const result = doc.transact(() => stage({ ...args, doc }, args.doc));
    Y.applyUpdate(args.doc, Y.encodeStateAsUpdate(doc, baseVector));
    return result;
  } finally {
    doc.destroy();
  }
}
