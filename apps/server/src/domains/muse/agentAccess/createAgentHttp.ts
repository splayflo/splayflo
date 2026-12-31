import { Elysia } from "elysia";
import {
  AGENT_CONSENT_PATH,
  AGENT_HTTP_ROUTES,
  AGENT_MCP_PATH,
  AGENT_OAUTH_ISSUER_PATH,
  AGENT_OAUTH_SCOPE,
  AGENT_RESOURCE_METADATA_PATH,
  AGENT_TOKEN_PATH,
} from "@/constants/agentHttp";
import { createAgentMcp } from "./createAgentMcp";
import type { createAgentTools } from "./createAgentTools";
import { readAgentPost } from "./readAgentPost";
import type { AgentActor } from "./types";

const MAX_OAUTH_BODY_BYTES = 64 * 1024;

/** The exact routes with their own authorization protocol. */
export type AgentHttp = {
  matches: (method: string, pathname: string) => boolean;
  handle: (request: Request) => Promise<Response>;
};

export function createAgentHttp(deps: {
  oauth: {
    handle: (request: Request) => Promise<Response>;
    verify: (request: Request) => Promise<AgentActor | null>;
  };
  origin: string;
  tools: ReturnType<typeof createAgentTools>;
  editEnabled: boolean;
}): AgentHttp {
  const { oauth, origin } = deps;
  const { host } = new URL(origin);
  const endpoints = new Set(
    AGENT_HTTP_ROUTES.map(({ method, path }) => `${method} ${path}`)
  );
  const matches = (method: string, path: string) =>
    endpoints.has(`${method} ${path}`);
  const mcp = createAgentMcp({ ...deps, verify: oauth.verify });

  async function route(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;
    if (!matches(request.method, pathname)) {
      return new Response(null, { status: 404 });
    }
    // Match the request host against the configured origin. Build OAuth
    // URLs from that origin even when a proxy forwards the request.
    if ((request.headers.get("host") ?? url.host).toLowerCase() !== host) {
      return Response.json({ error: "Host not allowed" }, { status: 403 });
    }
    const requestOrigin = request.headers.get("origin");
    const consent =
      request.method === "POST" && pathname === AGENT_CONSENT_PATH;
    if (
      (consent && requestOrigin !== origin) ||
      ((pathname === AGENT_MCP_PATH || pathname === AGENT_TOKEN_PATH) &&
        requestOrigin !== null &&
        requestOrigin !== origin)
    ) {
      return Response.json({ error: "Origin not allowed" }, { status: 403 });
    }
    if (pathname === AGENT_RESOURCE_METADATA_PATH) {
      return Response.json({
        resource: `${origin}${AGENT_MCP_PATH}`,
        authorization_servers: [`${origin}${AGENT_OAUTH_ISSUER_PATH}`],
        scopes_supported: [AGENT_OAUTH_SCOPE],
        bearer_methods_supported: ["header"],
      });
    }
    if (pathname === AGENT_MCP_PATH) {
      return mcp(request);
    }
    if (request.method === "POST") {
      const bounded = await readAgentPost(request, MAX_OAUTH_BODY_BYTES);
      return bounded instanceof Response ? bounded : oauth.handle(bounded);
    }
    return oauth.handle(request);
  }

  return {
    matches,
    async handle(request) {
      // Protocol-specific diagnostics must never include tokens, prompts or
      // a provider exception containing them. The request logger keeps status.
      const response = await route(request).catch(() =>
        Response.json({ error: "Agent service unavailable" }, { status: 503 })
      );
      const headers = new Headers(response.headers);
      headers.set("Cache-Control", "no-store");
      // The consent form limits the referrer to its origin so its same-origin
      // POST still carries Origin. Other responses default to no referrer.
      if (!headers.has("Referrer-Policy")) {
        headers.set("Referrer-Policy", "no-referrer");
      }
      return new Response(response.body, { status: response.status, headers });
    },
  };
}

export function createAgentHttpRoutes(agentHttp: AgentHttp) {
  const routes = new Elysia({ name: "muse-agent-http", strictPath: true });
  for (const { method, path } of AGENT_HTTP_ROUTES) {
    routes.route(method, path, ({ request }) => agentHttp.handle(request), {
      parse: "none",
      detail: { hide: true },
    });
  }
  return routes;
}
