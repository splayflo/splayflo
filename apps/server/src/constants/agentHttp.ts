export const AGENT_MCP_PATH = "/api/muse/agent/mcp";
export const AGENT_AUTHORIZE_PATH = "/api/muse/agent/authorize";
export const AGENT_CONSENT_PATH = "/api/muse/agent/consent";
export const AGENT_TOKEN_PATH = "/api/muse/agent/token";
export const AGENT_OAUTH_ISSUER_PATH = "/api/auth";
export const AGENT_OAUTH_SCOPE = "mcp";
export const AGENT_AUTHORIZATION_METADATA_PATH = `/.well-known/oauth-authorization-server${AGENT_OAUTH_ISSUER_PATH}`;
export const AGENT_RESOURCE_METADATA_PATH = `/.well-known/oauth-protected-resource${AGENT_MCP_PATH}`;

export const AGENT_HTTP_ROUTES = [
  { method: "GET", path: AGENT_RESOURCE_METADATA_PATH },
  { method: "GET", path: AGENT_AUTHORIZATION_METADATA_PATH },
  { method: "GET", path: AGENT_AUTHORIZE_PATH },
  { method: "GET", path: AGENT_CONSENT_PATH },
  { method: "POST", path: AGENT_CONSENT_PATH },
  { method: "POST", path: AGENT_TOKEN_PATH },
  { method: "GET", path: AGENT_MCP_PATH },
  { method: "POST", path: AGENT_MCP_PATH },
  { method: "DELETE", path: AGENT_MCP_PATH },
];
