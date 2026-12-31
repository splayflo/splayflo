import {
  type Ctx,
  JSON_RPC_ERROR_CODES,
  MCP_SESSION_ID_HEADER,
  McpServer,
  RpcError,
  StreamableHttpTransport,
} from "mcp-lite";
import {
  AGENT_OAUTH_SCOPE,
  AGENT_RESOURCE_METADATA_PATH,
} from "@/constants/agentHttp";
import { AGENT_TOOL_DEFINITIONS } from "./agentToolDefinitions";
import { callAgentTool } from "./callAgentTool";
import canvasWorkflow from "./canvas-workflow.md" with { type: "text" };
import type { createAgentTools } from "./createAgentTools";
import { readAgentPost } from "./readAgentPost";
import type { AgentActor } from "./types";

type TransportAuth = NonNullable<Ctx["authInfo"]>;

// A single upload can contain 16 MiB of base64 plus its JSON-RPC envelope.
const MAX_MCP_BODY_BYTES = 17 * 1024 * 1024;

/** Treat each HTTP request as a fresh MCP exchange with a verified connection. */
export function createAgentMcp(deps: {
  origin: string;
  verify: (request: Request) => Promise<AgentActor | null>;
  tools: ReturnType<typeof createAgentTools>;
  editEnabled: boolean;
}) {
  const { origin, verify, tools, editEnabled } = deps;
  const metadata = `${origin}${AGENT_RESOURCE_METADATA_PATH}`;
  const challenge = `Bearer resource_metadata="${metadata}", scope="${AGENT_OAUTH_SCOPE}"`;
  const actors = new WeakMap<TransportAuth, AgentActor>();
  const server = new McpServer({ name: "Muse", version: "1.0.0" });
  // mcp-lite 0.10 negotiates the protocol but omits the optional MCP instructions.
  server.use(async (ctx, next) => {
    await next();
    const response = ctx.response;
    if (
      ctx.request.method === "tools/list" &&
      response?.result &&
      typeof response.result === "object" &&
      "tools" in response.result &&
      Array.isArray(response.result.tools)
    ) {
      const actor = ctx.authInfo && actors.get(ctx.authInfo);
      const permission = actor && tools.permissions(actor);
      const legacy = new Set([
        "find_canvases",
        "open_canvas",
        "inspect_canvas",
        "read_preview",
        "apply_edits",
      ]);
      response.result = {
        ...response.result,
        tools: response.result.tools.filter(
          (tool) =>
            legacy.has(tool.name) ||
            (permission?.expanded &&
              ((tool.name !== "generation" && tool.name !== "chat") ||
                permission.execution))
        ),
      };
    }
    if (
      ctx.request.method === "initialize" &&
      response &&
      typeof response.result === "object" &&
      response.result !== null
    ) {
      response.result = { ...response.result, instructions: canvasWorkflow };
    }
  });
  server.onError((error) =>
    error instanceof RpcError
      ? { code: error.code, message: error.message }
      : {
          code: JSON_RPC_ERROR_CODES.INTERNAL_ERROR,
          message: "Could not complete the tool request",
        }
  );

  for (const name of [
    "find_canvases",
    "open_canvas",
    "inspect_canvas",
    "read_preview",
    "import_canvas",
    "export_canvas",
    "duplicate_canvas",
    "clipboard",
    "edit_selection",
    "edit_note",
    "canvas_versions",
    "deleted_canvases",
    "generation",
    "chat",
    "create_canvas",
    "manage_canvas",
    "upload_part",
    "upload_media",
    "read_media",
    "model_catalog",
    "node_catalog",
    "node_history",
    "apply_edits",
  ] satisfies (keyof typeof AGENT_TOOL_DEFINITIONS)[]) {
    if (
      [
        "apply_edits",
        "create_canvas",
        "manage_canvas",
        "duplicate_canvas",
        "import_canvas",
        "upload_part",
        "upload_media",
        "edit_selection",
        "edit_note",
        "deleted_canvases",
      ].includes(name) &&
      !editEnabled
    ) {
      continue;
    }
    server.tool(name, {
      ...AGENT_TOOL_DEFINITIONS[name],
      handler: (args, { authInfo, requestId }) => {
        if (requestId === null || requestId === undefined) {
          throw new RpcError(
            JSON_RPC_ERROR_CODES.INVALID_REQUEST,
            "Tool calls require a request ID"
          );
        }
        const actor = authInfo && actors.get(authInfo);
        if (actor === undefined) {
          throw new RpcError(
            JSON_RPC_ERROR_CODES.INTERNAL_ERROR,
            "Connection unavailable"
          );
        }
        return callAgentTool(tools, actor, name, args);
      },
    });
  }

  const dispatch = new StreamableHttpTransport().bind(server);
  return async (request: Request): Promise<Response> => {
    const actor = await verify(request);
    if (actor === null) {
      const error = request.headers.has("authorization")
        ? ', error="invalid_token"'
        : "";
      return Response.json(
        { error: "Agent authorization required" },
        { status: 401, headers: { "WWW-Authenticate": `${challenge}${error}` } }
      );
    }
    if (request.method !== "POST") {
      return new Response(null, { status: 405, headers: { Allow: "POST" } });
    }
    // mcp-lite still uses client-provided IDs to key active response streams
    // without a session adapter. Refuse them so each stream has a private ID.
    if (request.headers.has(MCP_SESSION_ID_HEADER)) {
      return Response.json(
        { error: "MCP sessions are unavailable" },
        { status: 400 }
      );
    }
    if (
      request.headers
        .get("content-type")
        ?.split(";", 1)[0]
        ?.trim()
        .toLowerCase() !== "application/json"
    ) {
      return Response.json(
        { error: "Expected application/json" },
        { status: 415 }
      );
    }
    const bounded = await readAgentPost(request, MAX_MCP_BODY_BYTES);
    if (bounded instanceof Response) {
      return bounded;
    }
    // The verifier already consumed the credential. Carry only the actor to
    // the tool handler, through the transport's request-local auth context.
    const authInfo = { token: "", scopes: [AGENT_OAUTH_SCOPE] };
    actors.set(authInfo, actor);
    return dispatch(bounded, { authInfo });
  };
}
