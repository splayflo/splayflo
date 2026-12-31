import { AGENT_INSPECTION_LIMITS } from "./createAgentTools";
import { agentCards } from "./graph/agentCatalog";
import { wireRoles } from "./graph/editAgentSelection";
import { AGENT_GRAPH_LIMITS } from "./graph/graphLimits";

const text = (maxLength: number) => ({
  type: "string",
  minLength: 1,
  maxLength,
});
const opaque = text(4096);
const canvasUrl = text(2048);
const revision = { type: "string", pattern: "^[A-Za-z0-9_-]{43}$" };
const ordinal = {
  type: "integer",
  minimum: 0,
  maximum: Number.MAX_SAFE_INTEGER,
};

function object(
  properties: Record<string, unknown>,
  required = Object.keys(properties)
) {
  return { type: "object", properties, required, additionalProperties: false };
}

const identity = object({
  id: text(512),
  incarnation: object({ client: ordinal, clock: ordinal }),
});
const reference = {
  oneOf: [identity, object({ name: text(AGENT_GRAPH_LIMITS.nameCharacters) })],
};
const markdown = {
  type: "string",
  maxLength: AGENT_GRAPH_LIMITS.markdownCharacters,
};
const op = (name: string) => ({ const: name });
const coordinates = {
  type: "number",
  minimum: -AGENT_GRAPH_LIMITS.position,
  maximum: AGENT_GRAPH_LIMITS.position,
};
const operations = {
  type: "array",
  minItems: 1,
  maxItems: AGENT_GRAPH_LIMITS.operations,
  items: {
    oneOf: [
      object(
        {
          op: op("create_node"),
          name: text(AGENT_GRAPH_LIMITS.nameCharacters),
          kind: {
            enum: [
              "note",
              "generate_text",
              "generate_image",
              "generate_video",
              "generate_sound",
              ...agentCards.keys(),
            ],
          },
          upload: opaque,
          position: object({ x: coordinates, y: coordinates }),
          text: markdown,
        },
        ["op", "name", "kind", "position"]
      ),
      object(
        {
          op: op("set_prompt"),
          node: reference,
          field: { enum: ["context", "user"] },
          fieldRevision: revision,
          inputRevision: revision,
          markdown,
        },
        ["op", "node", "field", "markdown"]
      ),
      object(
        {
          op: op("connect"),
          source: reference,
          sourceHandle: text(512),
          target: reference,
          targetHandle: text(512),
          inputRevision: revision,
        },
        ["op", "source", "sourceHandle", "target", "targetHandle"]
      ),
      object(
        {
          op: op("configure_node"),
          parent: { oneOf: [reference, { type: "null" }] },
          upload: { oneOf: [opaque, { type: "null" }] },
          node: reference,
          revision,
          label: { type: "string", maxLength: 160 },
          position: object({ x: coordinates, y: coordinates }),
          width: { type: "number", minimum: 1, maximum: 10_000 },
          height: { type: "number", minimum: 1, maximum: 10_000 },
          settings: { type: "object" },
        },
        ["op", "node"]
      ),
      object({ op: op("disconnect"), wire: identity, revision }),
    ],
  },
};

/** JSON schemas and instructions served by the MCP transport. */
export const AGENT_TOOL_DEFINITIONS = {
  canvas_versions: {
    description:
      "List this canvas's saved versions and audience revision. To restore a side, pass its version ID, side and the displayed audience revision.",
    inputSchema: object(
      {
        canvas: opaque,
        restore: object({
          versionId: text(512),
          side: { enum: ["before", "copy"] },
          audienceRevision: ordinal,
        }),
      },
      ["canvas"]
    ),
  },
  import_canvas: {
    description:
      "Import a Muse export manifest into an empty editable canvas. Upload its files to that destination and pass a mapping of asset IDs to upload references. Reuse the requestId on retry. Returns an explicit refusal for unsupported History or data.",
    inputSchema: object({
      canvas: opaque,
      requestId: text(128),
      manifest: { type: "object" },
      uploads: { type: "object", additionalProperties: opaque },
    }),
  },
  export_canvas: {
    description:
      "Read the editor-compatible manifest, including History, ordered graph, and a list of original media files. A manifest and its named files can be opened with Import canvas.",
    inputSchema: object({ canvas: opaque }),
    annotations: { readOnlyHint: true },
  },
  duplicate_canvas: {
    description:
      "Make a named independent copy in your library, preserving cards, wires, original media references and History. The copy starts idle and unpublished.",
    inputSchema: object({
      canvas: opaque,
      title: text(160),
      requestId: text(128),
    }),
    annotations: { idempotentHint: true },
  },
  deleted_canvases: {
    description:
      "List recoverable deletions in the connected library. Pass a listed canvasId to restore it as a new canvas.",
    inputSchema: object({ canvasId: text(512) }, []),
  },
  chat: {
    description:
      "Prepare a Chat message or retry with its saved user message ID. Review mode, model and any cache warning. Send the reviewed turn with the identical text or retry ID and plan. Status and stop use the same plan. Read the stored conversation through node_history. For a legacy delivery hold, acknowledge_reply takes the saved user message (retry), observed turn and chosen assistant reply ID. It releases the hold without running a model.",
    inputSchema: object(
      {
        canvas: opaque,
        node: text(512),
        action: {
          enum: ["prepare", "send", "status", "stop", "acknowledge_reply"],
        },
        turn: text(512),
        reply: text(512),
        mode: { enum: ["mock", "billable"] },
        text: { type: "string", maxLength: 12_000 },
        retry: text(512),
        plan: opaque,
      },
      ["canvas", "node", "action"]
    ),
  },
  generation: {
    description:
      "Read status for a card. To execute, prepare with explicit mode, review the model, operation and count, then run with the returned plan and identical mode. Retry the same plan after a lost reply. Stop or recover a bound batch with its observed IDs. For already materialized specialized inputs, pass the same preparedInput to prepare and run. Use the inspected graph revision, native v2 submission manifests, drafts and scoped upload handles for derived media. Operation, model, input ownership and explicit execution mode are checked before admission.",
    inputSchema: object(
      {
        canvas: opaque,
        node: text(512),
        action: {
          enum: [
            "status",
            "prepare",
            "run",
            "stop",
            "check",
            "retry-result",
            "dismiss",
          ],
        },
        mode: { enum: ["mock", "billable"] },
        plan: opaque,
        sequence: {
          type: "object",
          properties: {
            recipe: { enum: ["current", "missing"] },
            key: text(4096),
          },
          required: ["recipe"],
          additionalProperties: false,
        },
        preparedInput: object(
          {
            revision,
            uploads: { type: "array", items: opaque, maxItems: 128 },
            timeZone: text(128),
            children: {
              type: "array",
              minItems: 1,
              maxItems: 8,
              items: object({
                submission: { type: "object" },
                gen: { type: "object" },
                assets: { type: "object" },
                originals: { type: "array", items: text(64) },
                requirements: { type: "object" },
              }),
            },
          },
          ["revision", "uploads", "children"]
        ),
        batchId: text(128),
        runId: text(128),
        commandId: text(128),
      },
      ["canvas", "node", "action"]
    ),
    annotations: { destructiveHint: true, openWorldHint: true },
  },
  create_canvas: {
    description:
      "Create a named empty synced canvas in the signed-in library. Retry the identical title with the same requestId. Returns an ordinary Muse URL and open canvas handle. Requires canvas management consent.",
    inputSchema: object({ title: text(160), requestId: text(128) }),
    annotations: { idempotentHint: true },
  },
  manage_canvas: {
    description:
      "Rename or delete an editable canvas. Pass its exact current title as expectedTitle. Deletion requires the current revision from inspect_canvas and retires its sharing references.",
    inputSchema: object(
      {
        canvas: opaque,
        action: { enum: ["rename", "delete"] },
        expectedTitle: text(512),
        revision,
        title: text(160),
      },
      ["canvas", "action", "expectedTitle"]
    ),
    annotations: { destructiveHint: true },
  },
  upload_part: {
    description:
      "Upload larger files in ordered chunks. Start with the byte length and lowercase SHA-256, append up to 1 MiB decoded per call, then finish to receive a canvas-bound media handle. Staging expires after five minutes.",
    inputSchema: object(
      {
        canvas: opaque,
        action: { enum: ["start", "append", "finish", "cancel"] },
        id: text(128),
        kind: { enum: ["image", "audio", "video", "model"] },
        name: text(200),
        size: ordinal,
        hash: { type: "string", pattern: "^[a-f0-9]{64}$" },
        offset: ordinal,
        data: text(1_398_104),
      },
      ["canvas", "action"]
    ),
    annotations: { idempotentHint: true },
  },
  upload_media: {
    description:
      "Upload a file as canonical base64. Returns a canvas-bound upload reference for create_node. Choose media for image, video or audio. A file upload never launches a generation.",
    inputSchema: object({
      canvas: opaque,
      kind: { enum: ["image", "audio", "video", "model"] },
      name: text(200),
      data: text(16 * 1024 * 1024),
    }),
    annotations: { idempotentHint: true },
  },
  read_media: {
    description:
      "Read original bytes by node and optional History version, or by a file reference returned from export_canvas. Concatenate decoded chunks, passing nextOffset until null.",
    inputSchema: object(
      {
        canvas: opaque,
        node: text(512),
        version: text(512),
        file: opaque,
        offset: ordinal,
      },
      ["canvas"]
    ),
    annotations: { readOnlyHint: true },
  },
  model_catalog: {
    description:
      "List approved models and available operations for an output modality and execution mode. Pass a model ID to inspect its routing and allowed setting values.",
    inputSchema: object(
      {
        canvas: opaque,
        modality: { enum: ["text", "image", "video", "audio", "model"] },
        mode: { enum: ["mock", "billable"] },
        model: text(512),
      },
      ["canvas", "modality", "mode"]
    ),
    annotations: { readOnlyHint: true },
  },
  node_catalog: {
    description:
      "List the Muse picker. Request a kind for its settings, defaults, input and output handles and compatible targets. New cards may use their registered kind.",
    inputSchema: object({ canvas: opaque, kind: text(128) }, ["canvas"]),
    annotations: { readOnlyHint: true },
  },
  clipboard: {
    description:
      "Copy or cut a selection to a connection-bound clipboard. Paste into an editable canvas, or duplicate the selected cards in place. Supply the destination revision from inspect_canvas and a requestId for replay. A point places the selection's upper left corner. Rechecks both canvases on paste.",
    inputSchema: object(
      {
        canvas: opaque,
        revision,
        requestId: text(128),
        action: { enum: ["copy", "cut", "paste", "duplicate"] },
        ids: { type: "array", items: text(512), minItems: 1, maxItems: 128 },
        clipboard: opaque,
        point: object({ x: coordinates, y: coordinates }),
      },
      ["canvas", "revision", "requestId", "action"]
    ),
  },
  edit_selection: {
    description:
      "Edit a selection against the revision from inspect_canvas. Group ordinary cards, ungroup frames, or delete specified cards and their incident wires. Children of a removed frame keep their absolute positions. For order_inputs, supply every wire on the socket in the desired order. wire_role changes routing intent on generator Inputs wires. cut_wires disconnects the specified wires. tie_wires attaches them at point in the supplied lane order. move_tie and untie take one tie ID.",
    inputSchema: object(
      {
        canvas: opaque,
        revision,
        requestId: text(128),
        action: {
          enum: [
            "delete",
            "group",
            "ungroup",
            "order_inputs",
            "wire_role",
            "compose_layer",
            "cut_wires",
            "tie_wires",
            "move_tie",
            "untie",
          ],
        },
        ids: {
          type: "array",
          items: text(512),
          minItems: 1,
          maxItems: 128,
          uniqueItems: true,
        },
        layer: {
          type: "object",
          description:
            "Compose layer with x, y, width, rotation, flipX, flipY, opacity, normalized crop, brightness, contrast, saturation and hidden.",
        },
        role: { enum: wireRoles },
        point: object({ x: coordinates, y: coordinates }),
      },
      ["canvas", "revision", "requestId", "action", "ids"]
    ),
    annotations: { destructiveHint: true },
  },
  edit_note: {
    description:
      "Save a new manual Note version or delete an observed Note version. Pass the revision from node_history and exactly one of append (Markdown), remove (version ID), or fromChat. For fromChat, node and revision identify the source Chat and its conversation History. Inspect the Chat to choose its prompt socket. Place creates a linked Note. Update appends a changed prompt to that Note after checking noteRevision.",
    inputSchema: object(
      {
        canvas: opaque,
        node: text(512),
        revision,
        fromChat: object(
          {
            handle: text(512),
            action: { enum: ["place", "update"] },
            noteRevision: revision,
          },
          ["handle", "action"]
        ),
        append: markdown,
        remove: text(512),
      },
      ["canvas", "node", "revision"]
    ),
  },
  node_history: {
    description:
      "Read a card's newest History entries, follow nextPage, or get an individual version and its full text in chunks by version and offset. Set selection to an exact version ID and the observed revision to select it. For generated outputs, remove takes the same fields and deletes that version. Read a selected audio version for its ready tracks, revision and takeRevision, then pass take to choose a track.",
    inputSchema: object(
      {
        canvas: opaque,
        node: text(512),
        kind: { enum: ["llm", "text", "chat"] },
        selection: object({ version: text(512), revision }),
        take: object({
          version: text(512),
          trackId: text(512),
          revision,
          takeRevision: revision,
        }),
        remove: object({ version: text(512), revision }),
        page: object({ offset: ordinal, revision }),
        version: text(512),
        offset: ordinal,
      },
      ["canvas", "node", "kind"]
    ),
  },
  find_canvases: {
    description:
      "Find canvases this agent can access. When accessScope is selected_canvases, results include only canvases shared with this agent. Search by all or part of the title, or omit query to browse recently edited canvases. Exact matches come first. Results include title, role, last edit time (Unix milliseconds when known), and a reference for open_canvas. Pass nextPage as page with the same query to continue. On restart_search, repeat the original search.",
    inputSchema: object(
      {
        query: text(AGENT_INSPECTION_LIMITS.searchCharacters),
        page: object({ offset: { ...ordinal, minimum: 1 }, revision }),
      },
      []
    ),
    annotations: { readOnlyHint: true },
  },
  open_canvas: {
    description:
      "Supply exactly one of canvas (a reference from find_canvases) or url (an ordinary Muse canvas URL). Returns a canvas reference, role, capabilities, sharing revision, attached selection and graph overview. For “these cards,” pass the attached node IDs to inspect_canvas. Inspect the resulting wires or fields after an edit.",
    inputSchema: {
      ...object({ url: canvasUrl, canvas: opaque }, []),
      minProperties: 1,
      maxProperties: 1,
    },
    annotations: { readOnlyHint: true },
  },
  inspect_canvas: {
    description: `Inspect a canvas returned by open_canvas. Graph pages return up to ${AGENT_INSPECTION_LIMITS.graphPage} cards and wires. Focus on up to ${AGENT_INSPECTION_LIMITS.maxFocus} card IDs and read ${AGENT_INSPECTION_LIMITS.focusPage} detail results at a time. Use page to continue or since to read up to ${AGENT_INSPECTION_LIMITS.feedPage} changes per page. Consume the new cursor after completing all pages. Details give the exact socket handles, identities, preconditions and any supported current image preview.`,
    inputSchema: object(
      {
        canvas: opaque,
        focus: {
          type: "array",
          items: text(512),
          maxItems: AGENT_INSPECTION_LIMITS.maxFocus,
        },
        page: opaque,
        since: opaque,
      },
      ["canvas"]
    ),
    annotations: { readOnlyHint: true },
  },
  read_preview: {
    description:
      "Read a current authorized image preview referenced by inspect_canvas. The metadata-free PNG is at most 1024 pixels on its longest edge and 5 MiB. A replaced selection or revoked reference is unavailable.",
    inputSchema: object({ canvas: opaque, preview: opaque }),
    annotations: { readOnlyHint: true },
  },
  apply_edits: {
    description: `Apply up to ${AGENT_GRAPH_LIMITS.operations} ordered graph edits atomically on a canvas with Edit access. Use current sharing revision and original inspected field/input/wire preconditions. For a card created earlier in this batch, use its local name. Note text and prompt Markdown each allow up to ${AGENT_GRAPH_LIMITS.markdownCharacters} characters. Retry an ambiguous reply with the same request ID and identical input. Disconnect the observed wire before editing its driven prompt. This tool cannot run a model.`,
    inputSchema: object({
      canvas: opaque,
      sharingRevision: ordinal,
      requestId: text(128),
      operations,
    }),
    annotations: {
      readOnlyHint: false,
      idempotentHint: true,
      destructiveHint: true,
      openWorldHint: false,
    },
  },
};

export type AgentToolName = keyof typeof AGENT_TOOL_DEFINITIONS;
